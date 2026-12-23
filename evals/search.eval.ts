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
import { contactText, pageText } from "@plugreply/shared/page-text";
import { searchWords } from "@plugreply/shared/search-words";
import { expect, test } from "vitest";
import questions from "./questions.json";

const site = "https://kaveri-crafts.example";
const passMark = 45;
const thresholds = [0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7];

function setting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing`);
  return value;
}

const fake = process.env.EVAL_FAKE_AI === "1";
const url = setting("SUPABASE_URL");
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
  throw new Error("The evals change data, so they only run on a local Supabase");
}
const db = serverClient(url, setting("SUPABASE_SECRET_KEY"));
const ai = fake ? fakeAi() : restAi(setting("CLOUDFLARE_ACCOUNT_ID"), setting("WORKERS_AI_TOKEN"));

const read = (path: string) => readFileSync(new URL(path, import.meta.url));

/** Teaches Store A's bot the made-up shop, the way the learning worker does. */
async function teach(): Promise<string> {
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
      const chunks = chunkText(pageText(await ai.toMarkdown(file)));
      if (name === "index.html") {
        const contact = contactText(await ai.toMarkdown({ ...file, only: "header, footer" }));
        const [, title] = /<title>(.*)<\/title>/.exec(new TextDecoder().decode(bytes)) ?? [];
        chunks.unshift(...chunkText(`# ${title}\n${contact}`));
      }
      const embeddings = await ai.embed(chunks.map(textToEmbed));
      await replaceSourceChunks(db, {
        sourceId: source.sourceId,
        title: null,
        contentHash: name,
        embeddingModel: embedModel,
        chunks: chunks.map((chunk, i) => ({ ...chunk, embedding: embeddings[i] ?? [] })),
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

test("search finds the right page", async () => {
  const botId = await teach();

  async function ask<Q extends { question: string }>(list: Q[]) {
    const embeddings = await ai.embed(list.map((q) => q.question));
    return Promise.all(
      list.map(async (q, i) => {
        const rows = await matchChunks(db, {
          botId,
          embedding: embeddings[i] ?? [],
          query: searchWords(q.question),
        });
        return {
          ...q,
          rows,
          similarity: Math.max(0, ...rows.map((row) => row.similarity)),
          wordMatch: rows.some((row) => row.keywordMatch),
        };
      }),
    );
  }
  type Answer = Awaited<ReturnType<typeof ask>>[number];
  const top = (answer: Answer) => answer.rows.slice(0, 3);
  const rightPage = (answer: Answer & { page: string }) =>
    top(answer).some((row) => row.url === `${site}${answer.page}`);
  const rightFact = (answer: Answer & { fact: string }) =>
    top(answer).some((row) => row.content.includes(answer.fact));

  const known = await ask(questions.known);
  const unknown = await ask(questions.unknown);
  const languages = await ask(questions.languages);
  const footer = await ask(questions.footer);

  const found = known.filter(rightPage).length;
  console.log(`\nRight page in the top 3: ${found} of ${known.length} (needs ${passMark})`);
  console.log(`The fact itself in the top 3: ${known.filter(rightFact).length}`);
  for (const answer of known.filter((a) => !rightPage(a))) {
    const got = top(answer).map((row) => row.url?.replace(site, ""));
    console.log(`  missed: "${answer.question}" wants ${answer.page}, got ${got.join(", ")}`);
  }

  console.log(
    `Only at the bottom of the home page: ${footer.filter(rightFact).length} of ${footer.length}`,
  );

  console.log("\nOther languages, only for information:");
  for (const language of new Set(languages.map((a) => a.language))) {
    const answers = languages.filter((a) => a.language === language);
    console.log(`  ${language}: ${answers.filter(rightPage).length} of ${answers.length}`);
  }

  console.log("\nTelling known from unknown (found = similar enough, or a word match):");
  const count = (answers: Answer[], test: (answer: Answer) => boolean) =>
    `${answers.filter(test).length} of ${answers.length}`;
  console.table(
    thresholds.map((threshold) => ({
      threshold,
      "known, found": count(known, (a) => a.similarity >= threshold || a.wordMatch),
      "known, similarity only": count(known, (a) => a.similarity >= threshold),
      "unknown, not found": count(unknown, (a) => a.similarity < threshold && !a.wordMatch),
      "unknown, similarity only": count(unknown, (a) => a.similarity < threshold),
    })),
  );
  console.log(`Word match: known ${count(known, (a) => a.wordMatch)}`);
  console.log(`Word match: unknown ${count(unknown, (a) => a.wordMatch)}`);
  console.table(
    unknown.map((a) => ({
      question: a.question,
      similarity: a.similarity.toFixed(2),
      words: a.wordMatch,
    })),
  );

  if (!fake) {
    expect(found).toBeGreaterThanOrEqual(passMark);
    expect(footer.filter(rightFact)).toHaveLength(footer.length);
  }
});
