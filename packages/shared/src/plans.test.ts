import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { planFacts } from "./plans";

const folder = new URL("../../db/supabase/migrations/", import.meta.url);
const files = readdirSync(folder).map((name) => readFileSync(new URL(name, folder), "utf8"));

test("the first page says what the table plans says", () => {
  const rows = files.flatMap((sql) => [
    ...sql.matchAll(/^ {2}\('(\w+)', '(\w+)', (\d+), (\d+), \d+, (\d+), .*'\{([a-z,]+)\}'/gm),
  ]);
  expect(
    rows.map(([, id, name, paise, messages, pages, languages]) => ({
      id,
      name,
      price: Number(paise) / 100,
      messages: Number(messages),
      pages: Number(pages),
      onlyEnglish: languages === "en",
    })),
  ).toEqual(planFacts);
});

// Then the test above no longer reads the numbers that count.
test("no later migration changes these numbers", () => {
  const changes = files.flatMap((sql) => sql.match(/update public\.plans[^;]*/gi) ?? []);
  expect(changes.length).toBeGreaterThan(0);
  for (const change of changes) {
    expect(change).not.toMatch(
      /\b(name|price_inr_paise|messages_per_month|max_pages|languages)\s*=/,
    );
  }
});
