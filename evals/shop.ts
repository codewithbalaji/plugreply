import { readdirSync, readFileSync } from "node:fs";
import { embedModel, restAi } from "@plugreply/ai/index";
import { fakeAi } from "@plugreply/ai/testing";
import { serverClient } from "@plugreply/db/client";
import {
  addSources,
  createJob,
  DbError,
  failJob,
  finishJobStep,
  matchChunks,
  replaceSourceChunks,
} from "@plugreply/db/functions";
import { chunkText, textToEmbed } from "@plugreply/shared/chunks";
import { contactText, nameContact, pageText } from "@plugreply/shared/page-text";
import { searchWords } from "@plugreply/shared/search-words";

export const site = "https://kaveri-crafts.example";

function setting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing`);
  return value;
}

export const fake = process.env.EVAL_FAKE_AI === "1";
const url = setting("SUPABASE_URL");
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
  throw new Error("The evals change data, so they only run on a local Supabase");
}
const db = serverClient(url, setting("SUPABASE_SECRET_KEY"));
export const ai = fake
  ? fakeAi()
  : restAi(setting("CLOUDFLARE_ACCOUNT_ID"), setting("WORKERS_AI_TOKEN"));

const read = (path: string) => readFileSync(new URL(path, import.meta.url));

/**
 * Teaches Store A's bot the made-up shop, the way the learning worker does. `check` takes the notes to a chatbot
 * out first. The search score goes without: there are none, and the check would cost its units again.
 */
export async function teach(
  check?: (texts: string[]) => Promise<{ texts: string[]; leftOut: string[] }>,
): Promise<string> {
  // The seed gives the bot a random id. A plain query is fine here: this never leaves this computer.
  const { data: bot, error } = await db
    .from("bots")
    .select("id, account_id")
    .eq("store_name", "Store A")
    .single();
  if (error) throw new Error(`Store A's bot isn't there (${error.code}). Run pnpm db:reset`);

  const closed = [...`${read("store/robots.txt")}`.matchAll(/^Disallow: *(\S+)/gm)];
  const files = new Map(
    readdirSync(new URL("store/pages/", import.meta.url)).map((name) => [
      name === "index.html" ? `${site}/` : `${site}/${name.slice(0, -5).replaceAll("__", "/")}`,
      name,
    ]),
  );
  const pages = [...files.keys()].map((page) => ({
    url: page,
    priority: 0,
    blocked: closed.some(([, path]) => page.startsWith(`${site}${path}`)),
  }));

  const jobId = await createJob(db, {
    accountId: bot.account_id,
    botId: bot.id,
    type: "learn_site",
  }).catch((error) => {
    if (error instanceof DbError && error.code === "TOO_SOON") {
      throw new Error("The evals already ran on this database. Run pnpm db:reset first");
    }
    throw error;
  });
  try {
    let pieces = 0;
    const sources = await addSources(db, { jobId, pages });
    for (const source of sources) {
      const name = files.get(source.url);
      if (!name) continue;
      const bytes = new Uint8Array(read(`store/pages/${name}`)).buffer;
      const file = { name: "page.html", type: "text/html", bytes };
      let text = pageText(await ai.toMarkdown(file));
      let contact =
        name === "index.html"
          ? contactText(await ai.toMarkdown({ ...file, only: "header, footer" }))
          : "";
      if (check) {
        const { texts, leftOut } = await check([contact, text]);
        [contact = "", text = ""] = texts;
        if (leftOut.length > 0) console.log(`The page check left out of ${name}:`, leftOut);
      }
      const chunks = chunkText(text);
      if (contact) chunks.unshift(...chunkText(nameContact(contact)));
      const embeddings = await ai.embed(chunks.map(textToEmbed));
      await replaceSourceChunks(db, {
        sourceId: source.sourceId,
        title: null,
        contentHash: name,
        embeddingModel: embedModel,
        chunks: chunks.map((chunk, i) => ({ ...chunk, embedding: embeddings[i] ?? [] })),
        leftOut: [],
      });
      await finishJobStep(db, { jobId, sourceId: source.sourceId, outcome: "done" });
      pieces += chunks.length;
    }
    console.log(`Learned ${sources.length} pages, ${pieces} pieces`);
  } catch (error) {
    await failJob(db, { jobId, error: "stopped" }); // or the next try has to wait 15 minutes
    throw error;
  }
  return bot.id;
}

/** What the bot finds for each of these texts. `words`: when the word search looks for something else. */
export async function search(botId: string, texts: string[], words = texts.map(searchWords)) {
  const embeddings = await ai.embed(texts);
  return Promise.all(
    texts.map((_, i) =>
      matchChunks(db, { botId, embedding: embeddings[i] ?? [], query: words[i] ?? "" }),
    ),
  );
}
