import type { Db } from "@plugreply/db/client";
import { morningNumbers } from "@plugreply/db/functions";
import { inTime } from "./clean-up";
import { writeMorningEmail } from "./emails";
import type { SendEmail } from "./send-email";

type Settings = { APP_ENV: string; APP_URL: string; MORNING_EMAIL_TO?: string | undefined };

/**
 * One email to the operator each night, also when the clean-up or the numbers failed. Asks other servers 3 times at
 * most. Its key is the day, so when the night runs twice, Resend sends it once. Never throws.
 */
export async function morningEmail(
  db: Db,
  settings: Settings,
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
