import { type LearnMessage, learnMessage } from "@plugreply/shared/schemas/learning";
import type { Deps } from "./deps";
import { discover } from "./discover";
import { page } from "./page";

const maxRetries = 3; // the same as in wrangler.jsonc

/** Reads both queues: the pages to learn, and the messages that failed every time. */
export async function consume(batch: MessageBatch, deps: Deps): Promise<void> {
  const isDead = batch.queue.startsWith("learn-dlq");
  for (const message of batch.messages) {
    const parsed = learnMessage.safeParse(message.body);
    if (!parsed.success) {
      console.error({ event: "bad_message" });
      message.ack();
      continue;
    }
    const { type, jobId } = parsed.data;
    const started = Date.now();
    const log = { event: isDead ? "learn_dead" : "learn", type, jobId, attempt: message.attempts };
    try {
      const last = message.attempts > maxRetries;
      const result = isDead ? await giveUp(parsed.data, deps) : await run(parsed.data, last, deps);
      console.log({ ...log, result, ms: Date.now() - started });
      message.ack();
    } catch (error) {
      // Codes only: the text of an error can hold an address or a page's words.
      const { name, code } = error as { name?: unknown; code?: unknown };
      console.warn({ ...log, result: "retry", name, code, ms: Date.now() - started });
      message.retry({ delaySeconds: 10 * message.attempts });
    }
  }
}

function run(message: LearnMessage, last: boolean, deps: Deps) {
  return message.type === "discover"
    ? discover(message.jobId, last, deps)
    : page(message, last, deps);
}

/** The Worker was stopped every time, so the run must not wait for this message any longer. */
async function giveUp(message: LearnMessage, { store }: Deps): Promise<string> {
  const { jobId } = message;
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
