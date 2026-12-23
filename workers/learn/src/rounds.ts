import type { LearnMessage } from "@plugreply/shared/schemas/learning";
import type { Deps } from "./deps";

// A run waits as a whole. Every wait starts a new round, and a message belongs to one round. Messages
// from before there were rounds have none, which means 0.

/** Asks the queue to wake the run up after its wait, with the message that finds the pages. */
async function wakeUp(
  jobId: string,
  round: number,
  seconds: number,
  last: boolean,
  { queue, store }: Deps,
) {
  try {
    // One second more, so it doesn't come too early.
    await queue.sendBatch([
      { body: { type: "discover", jobId, round }, delaySeconds: seconds + 1 },
    ]);
  } catch (error) {
    if (!last) throw error; // the message comes again, and mayVisit asks again
    // Four refusals in a row: the day's free queue limit is used up. The run must not wait for nothing.
    await store.failJob({ jobId, error: "daily_limit" });
  }
}

/** Whether this message may visit the website now. Also ends a wait that is over. */
export async function mayVisit(
  message: LearnMessage,
  { again, last }: { again: boolean; last: boolean },
  deps: Deps,
): Promise<boolean> {
  const { type, jobId, round = 0 } = message;
  const now = await deps.store.getRound({ jobId });
  if (!now) return false; // the run has ended
  const { secondsLeft } = now;
  if (now.round !== round) {
    // This message may have started the wait and died before it asked for the wake-up. Asking twice is safe.
    if (again && now.round === round + 1 && secondsLeft !== null) {
      await wakeUp(jobId, now.round, secondsLeft, last, deps);
    }
    return false;
  }
  if (type === "page" || round === 0) return secondsLeft === null;
  // From here on it is a wake-up. When the run goes on already, this is its double, or it died halfway.
  if (secondsLeft === null) return again;
  if (secondsLeft > 0) {
    await wakeUp(jobId, round, secondsLeft, last, deps);
    return false;
  }
  return deps.store.resumeJob({ jobId, round });
}

/** The website asked us to wait: the whole run stops and is woken up later, or ends here. */
export async function pause(
  message: LearnMessage,
  seconds: number,
  last: boolean,
  deps: Deps,
): Promise<string> {
  const { jobId, round = 0 } = message;
  const sourceId = message.type === "page" ? message.sourceId : undefined;
  const wait = await deps.store.pauseJob({ jobId, round, seconds, sourceId });
  if (wait === null) return "refused";
  await wakeUp(jobId, round + 1, wait, last, deps);
  return "paused";
}
