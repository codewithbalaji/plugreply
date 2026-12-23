import { workersAi } from "@plugreply/ai/index";
import { fakeAi } from "@plugreply/ai/testing";
import { serverClient } from "@plugreply/db/client";
import { consume } from "./consume";
import { env } from "./env";
import { createStore } from "./store";

function createAi(binding: Ai | undefined) {
  if (env.AI_EMBED_MODEL === "fake") return fakeAi(); // env.ts allows it only on a computer or in CI
  if (!binding) throw new Error("The AI binding is missing");
  return workersAi(binding);
}

export default {
  queue: (batch, bindings) =>
    consume(batch, {
      store: createStore(serverClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY)),
      ai: createAi(bindings.AI),
      queue: bindings.LEARN_QUEUE,
      visits: {
        fetch: (...args) => fetch(...args),
        appUrl: env.APP_URL,
        testOrigin: env.TEST_SITE_ORIGIN,
      },
    }),
} satisfies ExportedHandler<Bindings>;
