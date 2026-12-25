import { existsSync, readFileSync } from "node:fs";
import { type AnswerModel, answerModels } from "@plugreply/ai/index";
import { expect, test } from "vitest";
import { runAnswers } from "./answers";
import { checkPieces, createCheck } from "./page-check";
import questions from "./questions.json";
import { ai, search, teach } from "./shop";

const { EVAL_MODEL: model = "", EVAL_ROUND: round = "short" } = process.env;
const isModel = (name: string): name is AnswerModel => name in answerModels;

// The questions nobody may see while tuning. Without the file, that part is left out.
const unseenFile = new URL("./unseen.json", import.meta.url);

// Without a model, `pnpm evals` is only the search score: both would teach the same bot. The
// button on GitHub says what it wants, and then a missing model is a mistake.
test.skipIf(!model && process.env.SCORE !== "answers")(
  "the bot answers right, or says that it doesn't know",
  async () => {
    if (!isModel(model)) {
      throw new Error(`EVAL_MODEL must be one of: ${Object.keys(answerModels).join(", ")}`);
    }
    if (round !== "short" && round !== "full") throw new Error("EVAL_ROUND must be short or full");
    const unseen =
      round === "full" && existsSync(unseenFile)
        ? JSON.parse(readFileSync(unseenFile, "utf8"))
        : undefined;
    if (round === "full" && !unseen) console.log("No evals/unseen.json: that part is left out");

    // The bot knows only what the page check lets through, so the score is about both.
    const { check, spent } = createCheck(ai);
    const checked = await checkPieces(questions, check);
    const botId = await teach(check);
    console.log(`The page check took ${Math.round(spent.units)} units`);
    const { isComplete } = await runAnswers({
      ai,
      model,
      search: async ({ meaning, words }) => (await search(botId, [meaning], [words]))[0] ?? [],
      questions: checked,
      unseen,
      round,
    });
    // A person reads the scores and picks the AI. Red only means: these scores prove nothing.
    expect(isComplete).toBe(true);
  },
);
