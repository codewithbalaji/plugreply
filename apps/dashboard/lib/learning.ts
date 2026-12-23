import { getCloudflareContext } from "@opennextjs/cloudflare";
import { serverClient } from "@plugreply/db/client";
import { createJob, failJob } from "@plugreply/db/functions";
import type { LearnMessage } from "@plugreply/shared/schemas/learning";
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

/** Starts reading a bot's website. When the queue refuses, the run is marked failed, so the owner can try again. */
export async function startLearning(bot: {
  accountId: string;
  botId: string;
  type: "learn_site" | "relearn_site";
}): Promise<string> {
  const db = secretDb();
  const jobId = await createJob(db, bot);
  try {
    await getCloudflareContext().env.LEARN_QUEUE.send({ type: "discover", jobId });
  } catch (error) {
    console.error(
      JSON.stringify({ event: "queue_refused", jobId, name: (error as { name?: string }).name }),
    );
    await failJob(db, { jobId, error: "not_started" });
  }
  return jobId;
}
