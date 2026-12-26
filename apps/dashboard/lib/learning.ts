import { type Db, serverClient } from "@bellreply/db/client";
import {
  alertsToQueue,
  confirmWebsite,
  createJob,
  DbError,
  failFaq,
  failJob,
  failPdf,
} from "@bellreply/db/functions";
import { AppError } from "@bellreply/shared/errors";
import type { LearnMessage } from "@bellreply/shared/schemas/learning";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { env } from "../env";

declare global {
  interface CloudflareEnv {
    LEARN_QUEUE: { send(message: LearnMessage): Promise<unknown> };
  }
}

/** The database with the secret key. Server routes only, after checking that the row is the owner's. */
export function secretDb() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is missing");
  return serverClient(env.NEXT_PUBLIC_SUPABASE_URL, key);
}

/** False when the queue refuses. */
async function sendToWorker(message: LearnMessage): Promise<boolean> {
  try {
    await getCloudflareContext().env.LEARN_QUEUE.send(message);
    return true;
  } catch (error) {
    const { name } = error as { name?: string };
    console.error(JSON.stringify({ event: "queue_refused", ...message, name }));
    return false;
  }
}

/**
 * Puts the emails that wait in the queue. What they tell about is saved, so a problem here changes nothing: the next visit
 * or the night takes them along.
 */
export async function queueEmails(db: Db): Promise<void> {
  try {
    const queue = getCloudflareContext().env.LEARN_QUEUE;
    const waiting = await alertsToQueue(db);
    await Promise.all(waiting.map((alertId) => queue.send({ type: "alert", alertId })));
  } catch (error) {
    const { name, code } = error as { name?: string; code?: string };
    console.error(JSON.stringify({ event: "emails_not_queued", name, code }));
  }
}

/** Starts reading a bot's website. `mayUse`: the owner just said that we may. When the queue refuses, the run is marked failed, so the owner can try again. */
export async function startLearning(bot: {
  accountId: string;
  botId: string;
  type: "learn_site" | "relearn_site";
  mayUse?: true;
}): Promise<string> {
  const db = secretDb();
  if (bot.mayUse) await confirmWebsite(db, bot);
  const jobId = await createJob(db, bot);
  if (!(await sendToWorker({ type: "discover", jobId }))) {
    await failJob(db, { jobId, error: "not_started" });
  }
  return jobId;
}

/** Teaches the bot a saved answer. When the queue refuses, the answer says so, and the owner can try again. */
export async function learnAnswer(sourceId: string): Promise<void> {
  if (await sendToWorker({ type: "faq", sourceId })) return;
  await failFaq(secretDb(), { sourceId, reason: "stopped" });
}

/** What the database says about an answer, in the owner's words. */
export function inAnswerWords(error: unknown): never {
  const code = error instanceof DbError && error.code;
  if (code === "LIMIT_REACHED") {
    throw new AppError(code, "Your plan is full. Remove an answer to add a new one.");
  }
  if (code === "TOO_SOON") {
    throw new AppError(
      code,
      "You've saved many answers in the last 24 hours. Please try again later.",
    );
  }
  throw error;
}

/** The same for a PDF whose file has arrived. */
export async function learnPdf(sourceId: string): Promise<void> {
  if (await sendToWorker({ type: "pdf", sourceId })) return;
  await failPdf(secretDb(), { sourceId, reason: "stopped" });
}
