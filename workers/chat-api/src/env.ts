import { env as raw } from "cloudflare:workers";
import { type AnswerModel, answerModels } from "@plugreply/ai/index";
import { parseEnv } from "@plugreply/shared/env";
import * as z from "zod"; // this way the build leaves out zod's translations, half of the chat worker

/** Only https://name, however it was typed. We compare these with what a browser sends. */
const address = z.url({ protocol: /^https?$/ }).transform((url) => new URL(url).origin);

const models = Object.keys(answerModels) as AnswerModel[];

export const settings = z
  .object({
    /** local also lets websites on this computer show the button (src/websites.ts). */
    APP_ENV: z.enum(["local", "dev", "prod"]),
    VERSION: z.string().min(1),
    APP_URL: address,
    CHAT_URL: address,
    SUPABASE_URL: address,
    SUPABASE_SECRET_KEY: z.string().min(1),
    /** 32 bytes in base64. `openssl rand -base64 32` makes one. */
    SESSION_SIGNING_KEY: z.string().regex(/^[A-Za-z0-9+/]{43}=$/),
    TURNSTILE_SITE_KEY: z.string().regex(/^[\w-]+$/), // goes into the window's page as it is
    TURNSTILE_SECRET_KEY: z.string().min(1),
    /** The AI that writes the answers. fake: free and always the same, the search too. Only on local. */
    AI_ANSWER_MODEL: z.enum(["fake", ...models]),
  })
  .refine((all) => all.APP_ENV === "local" || all.AI_ANSWER_MODEL !== "fake", {
    path: ["AI_ANSWER_MODEL"],
  });
export type Settings = z.infer<typeof settings>;

/** Checked once, when the Worker starts. With a setting missing it doesn't start, and the deploy fails. */
export const env = parseEnv(settings, raw);
