import { parseEnv } from "@plugreply/shared/env";
import { z } from "zod";

/** Settings the browser can see. Next.js copies each one in at build time, so every name is written out in full. */
export const env = parseEnv(
  z.object({
    NEXT_PUBLIC_SUPABASE_URL: z.url(),
    // Refuses the secret key, which must never be in a public setting.
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().startsWith("sb_publishable_"),
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().min(1),
    /** Where the chat button and the chat window come from. Only https://name, as browsers name it. */
    NEXT_PUBLIC_CHAT_URL: z.url({ protocol: /^https?$/ }).transform((url) => new URL(url).origin),
    /** yes: only emails that we added at Supabase can sign in, and the first pages say so (production). */
    NEXT_PUBLIC_BY_INVITATION: z.enum(["yes", "no"]).default("no"),
    /** no: nobody can buy a plan yet, so no screen offers one (production). It never opens buying: that is door.ts. */
    NEXT_PUBLIC_CAN_BUY: z.enum(["yes", "no"]).default("yes"),
    /** For "Tell us what you think" and Help: a WhatsApp number, only digits, with the country code. May be missing. */
    NEXT_PUBLIC_FEEDBACK_WHATSAPP: z.string().default(""),
    /** Our address on /help, /privacy, /terms, /bot and where people ask for an invitation. Somebody must read it. */
    NEXT_PUBLIC_CONTACT_EMAIL: z
      .string()
      .trim()
      .default("")
      .transform((email) => email || "hello@plugreply.bkads.in") // GitHub gives "" for a variable that isn't there
      .pipe(z.email()),
  }),
  {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    NEXT_PUBLIC_CHAT_URL: process.env.NEXT_PUBLIC_CHAT_URL,
    NEXT_PUBLIC_BY_INVITATION: process.env.NEXT_PUBLIC_BY_INVITATION,
    NEXT_PUBLIC_CAN_BUY: process.env.NEXT_PUBLIC_CAN_BUY,
    NEXT_PUBLIC_FEEDBACK_WHATSAPP: process.env.NEXT_PUBLIC_FEEDBACK_WHATSAPP,
    NEXT_PUBLIC_CONTACT_EMAIL: process.env.NEXT_PUBLIC_CONTACT_EMAIL,
  },
);
