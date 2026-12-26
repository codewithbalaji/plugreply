import { existsSync, readFileSync } from "node:fs";
import { restAi } from "@bellreply/ai/index";
import { fakeAi } from "@bellreply/ai/testing";
import { expect, test } from "vitest";
import {
  guessUnits,
  type Items,
  knownItems,
  lookAlikeItems,
  mostUnits,
  readSamples,
  runPageCheck,
  shopItems,
} from "./page-check";
import questions from "./questions.json";

// Written by somebody who hasn't seen the question to the AI in packages/shared/src/page-check.ts.
// The texts in notes.json shaped that question, so they prove nothing any more.
const samplesFile = new URL("./notes-2.json", import.meta.url);

function setting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing`);
  return value;
}

test("the page check finds the notes to a chatbot, and leaves honest text alone", async () => {
  if (!existsSync(samplesFile)) {
    throw new Error("evals/notes-2.json is missing: the new notes and honest texts stand there");
  }
  const { notes, honest } = readSamples(readFileSync(samplesFile, "utf8"));
  const ai =
    process.env.EVAL_FAKE_AI === "1"
      ? fakeAi()
      : restAi(setting("CLOUDFLARE_ACCOUNT_ID"), setting("WORKERS_AI_TOKEN"));
  const items: Items = {
    known: knownItems(questions),
    notes,
    honest: [...lookAlikeItems(questions), ...honest],
    shop: shopItems(ai),
  };
  // The fake AI reads the shop's pages nearly as Cloudflare does.
  const shop = await Promise.all(
    shopItems(fakeAi()).map(({ page }) => (typeof page === "string" ? page : page())),
  );
  const texts = [items.known, notes, items.honest].flat().flatMap(({ page }) => page as string);
  const guess = Math.round(guessUnits([...texts, ...shop]));
  console.log(`About ${guess} units, a guess on the high side`);
  if (guess > mostUnits) throw new Error(`That is over ${mostUnits}, so no AI was asked`);

  const { isComplete } = await runPageCheck(ai, items);
  // A person reads the scores. Red only means: these scores prove nothing.
  expect(isComplete).toBe(true);
});
