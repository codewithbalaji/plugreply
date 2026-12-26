import type { ApiError } from "@plugreply/shared/errors";

type Method = "POST" | "PUT" | "DELETE";
/** The words to show when it didn't work, and which fields were wrong, if the server named any. */
type Refused = { data?: undefined; error: string; fields?: Record<string, string> };

/**
 * Asks our own server for a change. Without an answer it stops waiting after 20 seconds. The change can be made all
 * the same, so load again what it changes.
 */
export async function ask<Answer>(
  method: Method,
  path: string,
  body?: unknown,
): Promise<{ data: Answer; error?: undefined; fields?: undefined } | Refused> {
  try {
    const response = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    const answer = await response.json();
    if (response.ok) return { data: answer as Answer };
    const { message, fields } = (answer as ApiError).error;
    return { error: message, fields };
  } catch {
    return { error: "That didn't work. Check your internet and try again." };
  }
}

/** The same when the answer doesn't matter: only the words to show when it didn't work. */
export const send = async (method: Method, path: string, body?: unknown) =>
  (await ask(method, path, body)).error;
