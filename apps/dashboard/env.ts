import { parseEnv } from "@plugreply/shared/env";
import { z } from "zod";

/** Settings the browser can see. Next.js copies each one in at build time, so every name is written out in full. */
export const env = parseEnv(
  z.object({
    NEXT_PUBLIC_SUPABASE_URL: z.url(),
    // Refuses the secret key, which must never be in a public setting.
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().startsWith("sb_publishable_"),
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().min(1),
  }),
  {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
  },
);
