import { env as raw } from "cloudflare:workers";
import { parseEnv } from "@bellreply/shared/env";
import { z } from "zod";
import openNext from "../.open-next/worker.js";
import { forward } from "./forward";
import { askForFullPage, isOpenToGoogle, secure } from "./security";

const settings = parseEnv(
  z.object({
    APP_ENV: z.string(),
    APP_URL: z.url(),
    SUPABASE_URL: z.url(),
    CHAT_URL: z.url(),
    OPEN_TO_GOOGLE: z.string().optional(),
  }),
  raw,
);
const { APP_URL, SUPABASE_URL, CHAT_URL } = settings;

export default {
  async fetch(request, env, ctx) {
    const response =
      forward(request, APP_URL) ?? (await openNext.fetch(askForFullPage(request), env, ctx));
    return secure(response, SUPABASE_URL, CHAT_URL, isOpenToGoogle(request.url, settings));
  },
} satisfies ExportedHandler;
