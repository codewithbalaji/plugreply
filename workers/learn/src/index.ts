import { workersAi } from "@plugreply/ai/index";
import { fakeAi } from "@plugreply/ai/testing";
import { serverClient } from "@plugreply/db/client";
import { createFiles } from "@plugreply/shared/files";
import { cleanUp } from "./clean-up";
import { consume } from "./consume";
import { env } from "./env";
import { createSender } from "./send-email";
import { createStore } from "./store";

function createAi(binding: Ai | undefined) {
  if (env.AI_EMBED_MODEL === "fake") return fakeAi(); // env.ts allows it only on a computer or in CI
  if (!binding) throw new Error("The AI binding is missing");
  return workersAi(binding);
}

export default {
  queue: (batch, bindings) => {
    const db = serverClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY);
    return consume(batch, {
      store: createStore(db),
      ai: createAi(bindings.AI),
      files: createFiles(db),
      queue: bindings.LEARN_QUEUE,
      sendEmail: createSender(env, (...args) => fetch(...args)),
      visits: {
        fetch: (...args) => fetch(...args),
        appUrl: env.APP_URL,
        testOrigin: env.TEST_SITE_ORIGIN,
      },
    });
  },
  // Every night at 3:00 in India: "triggers" in wrangler.jsonc.
  scheduled: async () => {
    const db = serverClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY);
    await cleanUp(db, createFiles(db));
  },
} satisfies ExportedHandler<Bindings>;
