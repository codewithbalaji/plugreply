import { workersAi } from "@bellreply/ai/index";
import { fakeAi } from "@bellreply/ai/testing";
import { type Db, serverClient } from "@bellreply/db/client";
import { createFiles } from "@bellreply/shared/files";
import { queueAlerts } from "./alert";
import { cleanUp } from "./clean-up";
import { consume } from "./consume";
import { env } from "./env";
import { morningEmail } from "./morning";
import { createSender } from "./send-email";
import { createStore } from "./store";

function createAi(binding: Ai | undefined) {
  if (env.AI_EMBED_MODEL === "fake") return fakeAi(); // env.ts allows it only on a computer or in CI
  if (!binding) throw new Error("The AI binding is missing");
  return workersAi(binding);
}

/** What it takes to send the owners their emails. */
const emailDeps = (db: Db, bindings: Bindings) => ({
  store: createStore(db),
  queue: bindings.LEARN_QUEUE,
  sendEmail: createSender(env, (...args) => fetch(...args)),
});

export default {
  queue: (batch, bindings) => {
    const db = serverClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY);
    return consume(batch, {
      ...emailDeps(db, bindings),
      ai: createAi(bindings.AI),
      files: createFiles(db),
      operator: env,
      visits: {
        fetch: (...args) => fetch(...args),
        appUrl: env.APP_URL,
        testOrigin: env.TEST_SITE_ORIGIN,
      },
    });
  },
  // Every night at 3:00 in India: "triggers" in wrangler.jsonc.
  scheduled: async (_controller, bindings) => {
    const db = serverClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY);
    const failed = await cleanUp(db, createFiles(db));
    const emails = emailDeps(db, bindings);
    await morningEmail(db, env, emails.sendEmail, failed);
    await queueAlerts(emails); // last: a plan that ended writes an email
  },
} satisfies ExportedHandler<Bindings>;
