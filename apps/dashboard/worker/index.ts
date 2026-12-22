import openNext from "../.open-next/worker.js";
import { askForFullPage, secure } from "./security";

export default {
  async fetch(request, env, ctx) {
    return secure(await openNext.fetch(askForFullPage(request), env, ctx));
  },
} satisfies ExportedHandler;
