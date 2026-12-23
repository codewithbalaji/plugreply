import { env as raw } from "cloudflare:workers";
import { parseEnv } from "@plugreply/shared/env";
import { z } from "zod";

/** Only https://name, however it was typed. We compare these with what a browser sends. */
const address = z.url({ protocol: /^https?$/ }).transform((url) => new URL(url).origin);

export const settings = z.object({
  /** local also lets websites on this computer show the button (src/websites.ts). */
  APP_ENV: z.enum(["local", "dev", "prod"]),
  VERSION: z.string().min(1),
  APP_URL: address,
  CHAT_URL: address,
  SUPABASE_URL: address,
  SUPABASE_SECRET_KEY: z.string().min(1),
  /** 32 bytes. `openssl rand -base64 32` makes one. */
  SESSION_SIGNING_KEY: z.base64().refine((key) => atob(key).length === 32),
  TURNSTILE_SITE_KEY: z.string().regex(/^[\w-]+$/), // goes into the window's page as it is
  TURNSTILE_SECRET_KEY: z.string().min(1),
});
export type Settings = z.infer<typeof settings>;

/** Checked once, when the Worker starts. With a setting missing it doesn't start, and the deploy fails. */
export const env = parseEnv(settings, raw);
