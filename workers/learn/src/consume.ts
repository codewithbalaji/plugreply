import { learnMessage, type RunMessage } from "@bellreply/shared/schemas/learning";
import { alert, queueAlerts } from "./alert";
import type { Deps } from "./deps";
import { discover } from "./discover";
import { failFaq, faq } from "./faq";
import { AskedToWait } from "./fetch-page";
import { usedUpEmail } from "./morning";
import { page } from "./page";
import { failPdf, pdf } from "./pdf";
import { mayVisit, pause } from "./rounds";

const maxRetries = 3; // the same as in wrangler.jsonc

/** Reads both queues: the pages, answers and PDFs to learn, the emails to send, and the messages that failed every time. */
export async function consume(batch: MessageBatch, deps: Deps): Promise<void> {
  const isDead = batch.queue.startsWith("learn-dlq");
  for (const message of batch.messages) {
    const parsed = learnMessage.safeParse(message.body);
    if (!parsed.success) {
      console.error({ event: "bad_message" });
      message.ack();
      continue;
    }
    const { data } = parsed;
    if (data.type === "alert") {
      await sendAlert(data.alertId, message, isDead, deps);
      continue;
    }
    if (data.type === "ai_used_up") {
      const next = isDead ? "done" : await usedUpEmail(data.day, deps.operator, deps.sendEmail);
      if (next === "again" && message.attempts <= maxRetries) message.retry({ delaySeconds: 60 });
      else message.ack();
      continue;
    }
    const started = Date.now();
    const log = {
      event: isDead ? "learn_dead" : "learn",
      type: data.type,
      ...("jobId" in data ? { jobId: data.jobId } : { sourceId: data.sourceId }),
      attempt: message.attempts,
    };
    try {
      const last = message.attempts > maxRetries;
      let result: string;
      if (data.type === "faq") {
        const { sourceId } = data;
        result = await (isDead ? failFaq(sourceId, "stopped", deps) : faq(sourceId, deps));
      } else if (data.type === "pdf") {
        const { sourceId } = data;
        result = await (isDead ? failPdf(sourceId, "stopped", deps) : pdf(sourceId, last, deps));
      } else if (isDead) result = await giveUp(data, deps);
      else result = await run(data, message.attempts > 1, last, deps);
      console.log({ ...log, result, ms: Date.now() - started });
      message.ack();
    } catch (error) {
      // Codes only: the text of an error can hold an address or a page's words.
      const { name, code } = error as { name?: unknown; code?: unknown };
      console.warn({ ...log, result: "retry", name, code, ms: Date.now() - started });
      message.retry({ delaySeconds: 10 * message.attempts });
    }
    await queueAlerts(deps);
  }
}

/** An email that isn't sent stays in the database, and queueAlerts finds it again. So nothing is lost here. */
async function sendAlert(alertId: string, message: Message, isDead: boolean, deps: Deps) {
  const { attempts } = message;
  const log = { event: isDead ? "learn_dead" : "learn", type: "alert", alertId, attempt: attempts };
  if (isDead) {
    console.log({ ...log, result: "waits" });
    message.ack();
    return;
  }
  const started = Date.now();
  try {
    const { result, error, again } = await alert(alertId, attempts > 1, deps);
    const line = { ...log, result, error, ms: Date.now() - started };
    if (error) console.warn(line);
    else console.log(line);
    if (again && attempts <= maxRetries) message.retry({ delaySeconds: again });
    else message.ack();
  } catch (error) {
    // The database didn't answer. Perhaps the email is claimed already, so not before claim_alert's 5 minutes.
    const { name, code } = error as { name?: unknown; code?: unknown };
    console.warn({ ...log, result: "retry", name, code, ms: Date.now() - started });
    message.retry({ delaySeconds: 5 * 60 + 5 });
  }
}

async function run(message: RunMessage, again: boolean, last: boolean, deps: Deps) {
  if (!(await mayVisit(message, { again, last }, deps))) return "ignored";
  try {
    return message.type === "discover"
      ? await discover(message, last, deps)
      : await page(message, last, deps);
  } catch (error) {
    if (error instanceof AskedToWait) return pause(message, error.seconds, last, deps);
    throw error;
  }
}

/** The Worker was stopped every time, so the run must not wait for this message any longer. */
async function giveUp(message: RunMessage, deps: Deps): Promise<string> {
  const { store } = deps;
  const { jobId } = message;
  // The run has gone on without it.
  if (!(await mayVisit(message, { again: true, last: true }, deps))) return "ignored";
  if (message.type === "discover") {
    await store.failJob({ jobId, error: "stopped" });
    return "stopped";
  }
  const { sourceId } = message;
  const source = await store.getSource({ sourceId });
  if (source?.jobId !== jobId) return "ignored";
  // Not "stopped": that page would keep its place in the plan's limit, and stop the Worker every time.
  await store.setSourceStatus({ sourceId, status: "failed", reason: "could_not_open" });
  await store.finishJobStep({ jobId, sourceId, outcome: "failed" });
  return "could_not_open";
}
