import type { ApiError } from "@plugreply/shared/errors";

/**
 * Asks our own server for a change. `error` holds the words to show when it didn't work. Without an answer it
 * stops waiting after 20 seconds. The change can be made all the same, so load again what it changes.
 */
export async function ask<Answer>(
  method: "POST" | "DELETE",
  path: string,
  body?: unknown,
): Promise<{ data: Answer; error?: undefined } | { data?: undefined; error: string }> {
  try {
    const response = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    const answer = await response.json();
    return response.ok ? { data: answer as Answer } : { error: (answer as ApiError).error.message };
  } catch {
    return { error: "That didn't work. Check your internet and try again." };
  }
}

/** The same when the answer doesn't matter: only the words to show when it didn't work. */
export const send = async (method: "POST" | "DELETE", path: string, body?: unknown) =>
  (await ask(method, path, body)).error;
