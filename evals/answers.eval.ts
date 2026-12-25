import { existsSync, readFileSync } from "node:fs";
import { type AnswerModel, answerModels } from "@plugreply/ai/index";
import { expect, test } from "vitest";
import { type AnswerRun, type Questions, runAgain, runAnswers } from "./answers";
import { checkPieces, createCheck } from "./page-check";
import questions from "./questions.json";
import { ai, fake, search, teach } from "./shop";

const { EVAL_MODEL: model = "", EVAL_ROUND: round = "short" } = process.env;
const isModel = (name: string): name is AnswerModel => name in answerModels;

/** The questions nobody may see while tuning. Without the file, that part is left out. */
function hidden(name: string) {
  const file = new URL(name, import.meta.url);
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  console.log(`No evals/${name}: that part is left out`);
}

// Without a model, `pnpm evals` is only the search score: both would teach the same bot. The
// button on GitHub says what it wants, and then a missing model is a mistake.
test.skipIf(!model && process.env.SCORE !== "answers")(
  "the bot answers right, or says that it doesn't know",
  async () => {
    if (!isModel(model)) {
      throw new Error(`EVAL_MODEL must be one of: ${Object.keys(answerModels).join(", ")}`);
    }
    if (round !== "short" && round !== "full" && round !== "again") {
      throw new Error("EVAL_ROUND must be short, full or again");
    }
    const unseen = round === "full" ? hidden("unseen.json") : undefined;
    const newLanguages = round === "full" ? hidden("language-new.json") : undefined;

    const from = (botId: string, asked: Questions): Omit<AnswerRun, "round"> => ({
      ai,
      model,
      search: async ({ meaning, words }) => (await search(botId, [meaning], [words]))[0] ?? [],
      questions: asked,
    });
    let isComplete: boolean;
    if (round === "again") {
      // Only about the search, so the page check doesn't take units here.
      const limit = fake ? Number.POSITIVE_INFINITY : undefined;
      ({ isComplete } = await runAgain(from(await teach(), questions), limit));
    } else {
      // The bot knows only what the page check lets through, so the score is about both.
      const { check, spent } = createCheck(ai);
      const checked = await checkPieces(questions, check);
      const botId = await teach(check);
      console.log(`The page check took ${Math.round(spent.units)} units`);
      ({ isComplete } = await runAnswers({ ...from(botId, checked), unseen, newLanguages, round }));
    }
    // A person reads the scores and picks the AI. Red only means: these scores prove nothing.
    expect(isComplete).toBe(true);
  },
);
