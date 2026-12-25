import { existsSync, readFileSync } from "node:fs";
import { type AnswerModel, answerModels } from "@plugreply/ai/index";
import { expect, test } from "vitest";
import { type AnswerRun, runAgain, runAnswers } from "./answers";
import questions from "./questions.json";
import { ai, fake, search, teach } from "./shop";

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
    if (round !== "short" && round !== "full" && round !== "again") {
      throw new Error("EVAL_ROUND must be short, full or again");
    }
    const unseen =
      round === "full" && existsSync(unseenFile)
        ? JSON.parse(readFileSync(unseenFile, "utf8"))
        : undefined;
    if (round === "full" && !unseen) console.log("No evals/unseen.json: that part is left out");

    const botId = await teach();
    const run: Omit<AnswerRun, "round"> = {
      ai,
      model,
      search: async ({ meaning, words }) => (await search(botId, [meaning], [words]))[0] ?? [],
      questions,
    };
    const { isComplete } =
      round === "again"
        ? await runAgain(run, fake ? Number.POSITIVE_INFINITY : undefined)
        : await runAnswers({ ...run, unseen, round });
    // A person reads the scores and picks the AI. Red only means: these scores prove nothing.
    expect(isComplete).toBe(true);
  },
);
