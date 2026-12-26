import { env as raw } from "cloudflare:workers";
import { parseEnv } from "@bellreply/shared/env";
import { z } from "zod";
import openNext from "../.open-next/worker.js";
import { forward } from "./forward";
import { askForFullPage, secure } from "./security";

const { APP_URL, SUPABASE_URL, CHAT_URL } = parseEnv(
  z.object({ APP_URL: z.url(), SUPABASE_URL: z.url(), CHAT_URL: z.url() }),
  raw,
);

export default {
  async fetch(request, env, ctx) {
    const response =
      forward(request, APP_URL) ?? (await openNext.fetch(askForFullPage(request), env, ctx));
    return secure(response, SUPABASE_URL, CHAT_URL);
  },
} satisfies ExportedHandler;
