import type { Settings } from "./env";

type Check = { success: boolean; hostname?: string; "error-codes"?: string[] };

/**
 * Asks Cloudflare about the human check's answer. Returns undefined when it is fine, otherwise why not,
 * for our log. Cloudflare means an answer for one use, but several requests at the same moment can each
 * get a yes: the limit on new chats is what stops those. When Cloudflare had trouble we ask once more, and
 * the idempotency key makes the two one question.
 */
export async function turnstileProblem(
  env: Settings,
  token: string,
  ip: string,
): Promise<string | undefined> {
  const body = JSON.stringify({
    secret: env.TURNSTILE_SECRET_KEY,
    response: token,
    remoteip: ip || undefined,
    idempotency_key: crypto.randomUUID(),
  });
  const check = (await ask(body)) ?? (await ask(body));
  if (!check) return "no-answer";
  if (!check.success) return check["error-codes"]?.join(",") || "refused";
  // Cloudflare's test keys, for a computer and CI, always say example.com.
  if (env.APP_ENV !== "local" && check.hostname !== new URL(env.CHAT_URL).hostname) {
    return "other-hostname";
  }
}

async function ask(body: string): Promise<Check | undefined> {
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      signal: AbortSignal.timeout(5000),
    });
    if (response.status >= 500) return;
    const check = await response.json<Check>();
    // Cloudflare's own trouble, not the visitor's.
    return check["error-codes"]?.includes("internal-error") ? undefined : check;
  } catch {
    return; // no reply, or not what Cloudflare promises
  }
}
