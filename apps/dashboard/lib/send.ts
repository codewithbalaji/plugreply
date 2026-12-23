import type { ApiError } from "@plugreply/shared/errors";

/**
 * Sends a change to our own server. Gives back the words to show when it didn't work. Without an answer it
 * stops waiting after 20 seconds. The change can be made all the same, so load again what it changes.
 */
export async function send(
  method: "POST" | "DELETE",
  path: string,
  body?: unknown,
): Promise<string | undefined> {
  try {
    const response = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    if (response.ok) return;
    return ((await response.json()) as ApiError).error.message;
  } catch {
    return "That didn't work. Check your internet and try again.";
  }
}
