import { env as raw } from "cloudflare:workers";
import { parseEnv } from "@plugreply/shared/env";
import { z } from "zod";
import openNext from "../.open-next/worker.js";
import { askForFullPage, secure } from "./security";

const { SUPABASE_URL, CHAT_URL } = parseEnv(
  z.object({ SUPABASE_URL: z.url(), CHAT_URL: z.url() }),
  raw,
);

export default {
  async fetch(request, env, ctx) {
    const response = await openNext.fetch(askForFullPage(request), env, ctx);
    return secure(response, SUPABASE_URL, CHAT_URL);
  },
} satisfies ExportedHandler;
