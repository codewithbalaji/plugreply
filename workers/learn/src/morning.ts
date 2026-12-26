import type { Db } from "@bellreply/db/client";
import { morningNumbers } from "@bellreply/db/functions";
import { inTime } from "./clean-up";
import { writeMorningEmail, writeUsedUpEmail } from "./emails";
import type { SendEmail } from "./send-email";

export type Operator = { APP_ENV: string; APP_URL: string; MORNING_EMAIL_TO?: string | undefined };

/**
 * One email to the operator each night, also when the clean-up or the numbers failed. Asks other servers 3 times at
 * most. Its key is the day, so when the night runs twice, Resend sends it once. Never throws.
 */
export async function morningEmail(
  db: Db,
  settings: Operator,
  sendEmail: SendEmail | undefined,
  /** Parts of the clean-up. */
  failed: number,
): Promise<void> {
  const event = "morning_email";
  const { APP_ENV, MORNING_EMAIL_TO: to } = settings;
  if (!to || !sendEmail) {
    console.log({ event, result: to ? "no_key" : "no_address" });
    return;
  }
  try {
    const numbers = await inTime(morningNumbers(db)).catch(({ name, code }) => {
      console.error({ event: "morning_numbers_failed", name, code });
      return undefined;
    });
    const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }); // 2027-01-14
    const email = {
      to,
      key: `morning:${APP_ENV}:${day}`, // dev and prod can share one account at Resend
      ...writeMorningEmail(numbers, failed, settings),
    };
    let sending = await sendEmail(email);
    if (sending.result === "again") {
      await new Promise((done) => setTimeout(done, 5000));
      sending = await sendEmail(email);
    }
    if (sending.result === "sent") console.log({ event, ...sending });
    else console.error({ event, ...sending });
  } catch (error) {
    const { name, code } = error as { name?: string; code?: string };
    console.error({ event, result: "failed", name, code });
  }
}

/**
 * One email to the operator on a day when the chat found the free AI used up. Its key is that day, so of many messages
 * Resend sends one. Says whether the queue should bring the message back.
 */
export async function usedUpEmail(
  day: string,
  settings: Operator | undefined,
  sendEmail: SendEmail | undefined,
): Promise<"done" | "again"> {
  const event = "used_up_email";
  const to = settings?.MORNING_EMAIL_TO;
  if (!settings || !to || !sendEmail) {
    console.log({ event, result: to ? "no_key" : "no_address" });
    return "done";
  }
  const key = `ai_used_up:${settings.APP_ENV}:${day}`; // dev and prod can share one account at Resend
  const sending = await sendEmail({ to, key, ...writeUsedUpEmail(settings) });
  if (sending.result === "sent") console.log({ event, ...sending });
  else console.error({ event, ...sending });
  return sending.result === "again" ? "again" : "done";
}
