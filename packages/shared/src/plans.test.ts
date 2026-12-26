import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { planFacts } from "./plans";

const folder = new URL("../../db/supabase/migrations/", import.meta.url);
const files = readdirSync(folder).map((name) => readFileSync(new URL(name, folder), "utf8"));

/** One plan of the insert. auto_relearn and has_insights aren't built, so no page says them. */
const row =
  /^ {2}\('(\w+)', '(\w+)', (\d+), (\d+), \d+, (\d+), (\d+), (\d+), (\d+), '\{([a-z,]+)\}', (\w+), '\w+', \w+, (\w+)\)/gm;

/** The AI answers in 24 hours came later: a number for everybody, then two of their own. */
function aDay(id: string) {
  const all = files.join("\n");
  const own = [...all.matchAll(/set max_ai_a_day = (\d+) where id = '(\w+)'/g)];
  const everybody = all.match(/add column max_ai_a_day integer not null default (\d+)/);
  return Number(own.find(([, , plan]) => plan === id)?.[1] ?? everybody?.[1]);
}

test("the first page and the prices say what the table plans says", () => {
  const rows = files.flatMap((sql) => [...sql.matchAll(row)]);
  expect(
    rows.map(
      ([, id = "", name, paise, messages, pages, pdfs, answers, days, languages, by, alerts]) => ({
        id,
        name,
        price: Number(paise) / 100,
        messages: Number(messages),
        aDay: aDay(id),
        pages: Number(pages),
        pdfs: Number(pdfs),
        answers: Number(answers),
        days: Number(days),
        onlyEnglish: languages === "en",
        emails: alerts === "true",
        poweredBy: by === "true",
      }),
    ),
  ).toEqual(planFacts);
});

// Then the test above no longer reads the numbers that count.
test("no later migration changes these numbers", () => {
  const changes = files.flatMap((sql) => sql.match(/update public\.plans[^;]*/gi) ?? []);
  expect(changes).toHaveLength(2);
  for (const change of changes) {
    expect(change).toMatch(/^update public\.plans set max_ai_a_day = \d+ where id = '\w+'$/);
  }
});
