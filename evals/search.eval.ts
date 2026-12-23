import { expect, test } from "vitest";
import questions from "./questions.json";
import { fake, search, site, teach } from "./shop";

const passMark = 45;
const thresholds = [0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7];

test("search finds the right page", async () => {
  const botId = await teach();

  async function ask<Q extends { question: string }>(list: Q[]) {
    const found = await search(
      botId,
      list.map((q) => q.question),
    );
    return list.map((q, i) => {
      const rows = found[i] ?? [];
      return {
        ...q,
        rows,
        similarity: Math.max(0, ...rows.map((row) => row.similarity)),
        wordMatch: rows.some((row) => row.keywordMatch),
      };
    });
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
