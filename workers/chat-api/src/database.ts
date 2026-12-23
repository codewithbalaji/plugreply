import type { Db } from "@plugreply/db/client";
import { DbError } from "@plugreply/db/functions";

/**
 * Calls the database's functions over plain HTTP. Supabase's library would cost computing time in every
 * fresh worker, and this Worker needs only `rpc`. What the database says went wrong ends in DbError,
 * which keeps the code and drops the words.
 */
export function plainDb(url: string, secretKey: string): Db {
  return {
    async rpc(name: string, args: unknown) {
      try {
        const response = await post(`${url}/rest/v1/rpc/${name}`, secretKey, secretKey, args);
        const data = response.status === 204 ? null : await response.json(); // 204: a function without an answer
        return response.ok ? { data, error: null } : { data: null, error: data };
      } catch {
        return { data: null, error: {} }; // no answer, or not JSON
      }
    },
  } as unknown as Db;
}

const post = (url: string, apikey: string, token: string, body: unknown) =>
  fetch(url, {
    method: "POST",
    headers: { apikey, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });

/**
 * The account of the owner who is signed in with this Supabase access token, or undefined.
 * Asks Supabase's sign-in too, so the token of somebody who signed out doesn't count. my_account_id runs as
 * that owner: without a real one it finds nothing, whatever the key next to it may do.
 */
export async function ownerAccount(url: string, secretKey: string, token: string) {
  const [user, account] = await Promise.all([
    fetch(`${url}/auth/v1/user`, {
      headers: { apikey: secretKey, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    }),
    post(`${url}/rest/v1/rpc/my_account_id`, secretKey, token, {}),
  ]);
  if (user.status >= 500 || account.status >= 500) throw new DbError("NO_ANSWER", "my_account_id");
  if (!user.ok || !account.ok) return;
  return (await account.json<string | null>()) ?? undefined;
}
