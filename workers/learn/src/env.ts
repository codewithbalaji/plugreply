import { env as raw } from "cloudflare:workers";
import { embedModel } from "@plugreply/ai/index";
import { parseEnv } from "@plugreply/shared/env";
import { z } from "zod";

const shared = {
  APP_URL: z.url(),
  SUPABASE_URL: z.url(),
  SUPABASE_SECRET_KEY: z.string().min(1),
};

/** The fake AI and the made-up shop exist only when APP_ENV is local. Anywhere else the Worker refuses to start. */
export const settings = z.discriminatedUnion("APP_ENV", [
  z.object({
    ...shared,
    APP_ENV: z.literal("local"),
    AI_EMBED_MODEL: z.enum(["fake", embedModel]),
    TEST_SITE_ORIGIN: z.url().optional(),
  }),
  z.object({
    ...shared,
    APP_ENV: z.enum(["dev", "prod"]),
    AI_EMBED_MODEL: z.literal(embedModel),
    TEST_SITE_ORIGIN: z.undefined().optional(),
  }),
]);

export const env = parseEnv(settings, raw);
