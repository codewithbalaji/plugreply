import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

/**
 * In ms. The database stops a question after seconds by itself. A PDF of 10 MB takes the longest, and even a slow line
 * brings it in this time.
 */
const longestCall = 30_000;

/**
 * The database with the secret key, which skips row-level security. For Workers and server routes
 * only, and only through functions.ts.
 */
export function serverClient(url: string, secretKey: string) {
  return createClient<Database>(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (input, init) =>
        fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(longestCall) }),
    },
  });
}
export type Db = ReturnType<typeof serverClient>;
