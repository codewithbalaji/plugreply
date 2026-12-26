import type { Db } from "@bellreply/db/client";
import { DbError } from "@bellreply/db/functions";

const callMs = 10_000;

/**
 * Calls the database's functions over plain HTTP. Supabase's library would cost computing time in every
 * fresh worker, and this Worker needs only `rpc`. What the database says went wrong ends in DbError,
 * which keeps the code and drops the words. `wait` says how many ms the next call may take.
 */
export function plainDb(url: string, secretKey: string, wait = () => callMs): Db {
  return {
    async rpc(name: string, args: unknown) {
      try {
        const response = await post(
          `${url}/rest/v1/rpc/${name}`,
          { apikey: secretKey },
          args,
          wait(),
        );
        const data = response.status === 204 ? null : await response.json(); // 204: a function without an answer
        return response.ok ? { data, error: null } : { data: null, error: data };
      } catch {
        return { data: null, error: {} }; // no answer, or not JSON
      }
    },
  } as unknown as Db;
}

/** Our own key goes only into `apikey`: it isn't a sign-in token, and Supabase doesn't want it as one. */
const post = (url: string, headers: Record<string, string>, body: unknown, ms = callMs) =>
  fetch(url, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(Math.max(0, ms)),
  });

/**
 * The account of the owner who is signed in with this Supabase access token, or undefined.
 * Asks Supabase's sign-in too, so the token of somebody who signed out doesn't count. my_account_id runs as
 * that owner: without a real one it finds nothing, whatever the key next to it may do.
 */
export async function ownerAccount(url: string, secretKey: string, token: string) {
  const headers = { apikey: secretKey, Authorization: `Bearer ${token}` };
  try {
    const answers = await Promise.all([
      fetch(`${url}/auth/v1/user`, { headers, signal: AbortSignal.timeout(callMs) }),
      post(`${url}/rest/v1/rpc/my_account_id`, headers, {}),
    ]);
    if (answers.every((answer) => answer.ok)) {
      return (await answers[1].json<string | null>()) ?? undefined;
    }
    // Only a clear no means "signed out". The rest is Supabase's own trouble.
    if (!answers.some(({ status }) => status === 429 || status >= 500)) return;
  } catch {
    // no answer in time, or not JSON
  }
  throw new DbError("NO_ANSWER", "my_account_id");
}
