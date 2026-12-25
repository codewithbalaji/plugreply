import type { Deps } from "./deps";
import { writeEmail } from "./emails";

const hour = 60 * 60;

/** `again`: the seconds after which the queue brings this message back. */
type Outcome = { result: string; error?: string; again?: number };

/** A little later than the database's own time, so the message doesn't come too early. */
const after = (seconds: number) => seconds + 5;

/** Sends one email to an owner. Safe to run twice, also at the same moment: claimAlert gives it to one. */
export async function alert(
  alertId: string,
  isRepeat: boolean,
  { store, sendEmail, visits }: Pick<Deps, "store" | "sendEmail" | "visits">,
): Promise<Outcome> {
  if (!sendEmail) return { result: "no_key" }; // it waits in the database
  const found = await store.claimAlert({ alertId });
  if (!found) return { result: "ignored" };
  if ("waitSeconds" in found) {
    // Another message is sending it. But when this one comes again, that was perhaps this one, and it died.
    return isRepeat ? { result: "taken", again: after(found.waitSeconds) } : { result: "ignored" };
  }
  const { email: to, attempts } = found;
  const sending = to
    ? await sendEmail({ to, key: alertId, ...writeEmail(found, visits.appUrl) })
    : ({ result: "never", error: "no_address" } as const);

  if (sending.result === "sent") {
    await store.finishAlert({ alertId });
    return { result: "sent" };
  }
  const { error } = sending;
  if (sending.result === "never") {
    await store.finishAlert({ alertId, error });
    return { result: "refused", error };
  }
  // 1, 5 and 25 minutes, 2 hours, then every 6 hours
  const waitSeconds =
    sending.result === "later" ? 6 * hour : Math.min(60 * 5 ** (attempts - 1), 6 * hour);
  await store.finishAlert({ alertId, error, waitSeconds });
  return { result: "waits", error, again: after(waitSeconds) };
}

/**
 * Puts the emails that wait in the queue. Runs after every message about learning: that is when a bot becomes
 * ready, and it finds what got lost earlier. And each night, after plans have ended. Never throws: nothing here
 * depends on email.
 */
export async function queueAlerts({
  store,
  sendEmail,
  queue,
}: Pick<Deps, "store" | "sendEmail" | "queue">): Promise<void> {
  if (!sendEmail) return;
  try {
    const alertIds = await store.alertsToQueue();
    if (alertIds.length === 0) return;
    await queue.sendBatch(alertIds.map((alertId) => ({ body: { type: "alert", alertId } })));
  } catch (error) {
    const { name, code } = error as { name?: string; code?: string };
    console.warn({ event: "alerts_not_queued", name, code });
  }
}
