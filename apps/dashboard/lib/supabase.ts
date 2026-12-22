import type { Database } from "@plugreply/db/types";
import { createBrowserClient } from "@supabase/ssr";
import { env } from "../env";

/** Supabase as the signed-in owner. Call it in the browser only; it also keeps the sign-in fresh. */
export function supabase() {
  return createBrowserClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    // The library doesn't set Secure by itself. A local http address can't use it.
    { cookieOptions: { sameSite: "lax", secure: location.protocol === "https:" } },
  );
}
