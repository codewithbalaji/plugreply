import type { Email } from "./emails";

/** `key`: the same key within 24 hours is the same email, so asking twice sends once. */
export type SendEmail = (email: Email & { to: string; key: string }) => Promise<Sending>;
/**
 * "again": the trouble may pass. "later": it takes hours, or a person has to repair it. "never": this email or
 * its address is refused. `error` is a code. Resend's own words can repeat the address, so they stop here.
 */
export type Sending = { result: "sent" } | { result: "again" | "later" | "never"; error: string };

/** Sends with Resend's HTTP API (https://resend.com/docs/api-reference/errors). */
export function resend(options: { apiKey: string; from: string; fetch: typeof fetch }): SendEmail {
  return async ({ to, key, subject, html, text }) => {
    let response: Response;
    try {
      response = await options.fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${options.apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": key,
          "User-Agent": "PlugReply", // without one Resend says 403
        },
        body: JSON.stringify({ from: options.from, to, subject, html, text }),
        signal: AbortSignal.timeout(10_000), // well under the 5 minutes of claim_alert
      });
    } catch {
      return { result: "again", error: "no_answer" };
    }
    if (response.ok) {
      await response.body?.cancel();
      return { result: "sent" };
    }
    const { status } = response;
    const { name } = (await response.json<{ name?: unknown } | null>().catch(() => null)) ?? {};
    const code = typeof name === "string" && /^\w{1,60}$/.test(name) ? name : "";
    // It took this email before, and a name in it has changed since. Never twice.
    if (code === "invalid_idempotent_request") return { result: "sent" };
    const error = `${status} ${code}`.trim();
    if (status === 400 || status === 422) return { result: "never", error };
    // Our key or our domain, or the emails of the day or month are used up.
    if (status === 401 || status === 403 || code.endsWith("quota_exceeded")) {
      return { result: "later", error };
    }
    return { result: "again", error };
  };
}

/** On a computer and in CI: nothing leaves, and the row in `alerts` says sent. */
export const fakeSendEmail: SendEmail = async () => ({ result: "sent" });
