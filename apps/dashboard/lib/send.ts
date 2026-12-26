import type { ApiError } from "@bellreply/shared/errors";
import { leave } from "./leave";

type Method = "POST" | "PUT" | "DELETE";
/** The words to show when it didn't work, and which fields were wrong, if the server named any. */
type Refused = { data?: undefined; error: string; fields?: Record<string, string> };

/**
 * Asks our own server for a change. Without an answer it stops waiting after 20 seconds. The change can be made all
 * the same, so load again what it changes. Somebody who isn't signed in any more goes to sign-in.
 */
export async function ask<Answer>(
  method: Method,
  path: string,
  body?: unknown,
): Promise<{ data: Answer; error?: undefined; fields?: undefined } | Refused> {
  let response: Response;
  let text: string;
  try {
    response = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    text = await response.text();
  } catch {
    return { error: "That didn't work. Check your internet and try again." };
  }
  if (response.status === 401) leave("/signin");
  try {
    const answer: unknown = JSON.parse(text);
    if (response.ok) return { data: answer as Answer };
    const { message, fields } = (answer as ApiError).error;
    return { error: message, fields };
  } catch {
    return { error: "Something went wrong. Please try again." }; // an error page, not our server's answer
  }
}

/** The same when the answer doesn't matter: only the words to show when it didn't work. */
export const send = async (method: Method, path: string, body?: unknown) =>
  (await ask(method, path, body)).error;
