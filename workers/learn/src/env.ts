import { env as raw } from "cloudflare:workers";
import { embedModel } from "@bellreply/ai/index";
import { parseEnv } from "@bellreply/shared/env";
import { z } from "zod";

const shared = {
  APP_URL: z.url(),
  SUPABASE_URL: z.url(),
  SUPABASE_SECRET_KEY: z.string().min(1),
  /** Who gets the morning email, and the one that the free AI is used up. Missing or empty: nobody. Never log it. */
  MORNING_EMAIL_TO: z.string().trim().optional(),
};

/** The fake AI and the made-up shop exist only when APP_ENV is local. Anywhere else the Worker refuses to start. */
export const settings = z.discriminatedUnion("APP_ENV", [
  z.object({
    ...shared,
    APP_ENV: z.literal("local"),
    AI_EMBED_MODEL: z.enum(["fake", embedModel]),
    TEST_SITE_ORIGIN: z.url().optional(),
    RESEND_API_KEY: z.undefined().optional(), // no real email from a computer or CI
  }),
  z.object({
    ...shared,
    APP_ENV: z.enum(["dev", "prod"]),
    AI_EMBED_MODEL: z.literal(embedModel),
    TEST_SITE_ORIGIN: z.undefined().optional(),
    /** Missing or empty: emails wait in the database, and learning goes on. */
    RESEND_API_KEY: z.string().trim().optional(),
    EMAIL_FROM: z.string().regex(/^[^<>]+ <[^\s<>@]+@[^\s<>@]+>$/), // Name <address>
    /** Where an owner's "Reply" goes. The deploy sets it. A wrong one stops the deploy: Resend would refuse every email. */
    CONTACT_EMAIL: z.string().trim().pipe(z.literal("").or(z.email())).optional(),
  }),
]);

export const env = parseEnv(settings, raw);
