import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

/**
 * The database with the secret key, which skips row-level security. For Workers and server routes
 * only, and only through functions.ts.
 */
export function serverClient(url: string, secretKey: string) {
  return createClient<Database>(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
export type Db = ReturnType<typeof serverClient>;
