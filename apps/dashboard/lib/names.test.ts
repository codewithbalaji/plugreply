import { expect, test } from "vitest";
import { botNameFor, startNames } from "./names";

test.each([
  ["www.priyasarees.in", "priyasarees.in", "priyasarees.in Help"],
  ["https://www.priyasarees.in", "priyasarees.in", "priyasarees.in Help"],
  ["https://wwwsarees.in", "wwwsarees.in", "wwwsarees.in Help"],
])("the names of a new bot for %s", (website, storeName, name) => {
  expect(startNames(website)).toEqual({ storeName, name });
});

// The same as in packages/db/supabase/tests/database/knowledge.test.sql, for name_business.
test("the bot's name is made as in the database: 35 letters, and no space before Help", () => {
  expect(botNameFor("Kaveri Crafts")).toBe("Kaveri Crafts Help");
  expect(botNameFor("long ".repeat(12).trim())).toBe("long long long long long long long Help");
  expect(botNameFor("😀".repeat(40))).toBe(`${"😀".repeat(35)} Help`);
  expect(botNameFor("கோ".repeat(20))).toBe(`${"கோ".repeat(17)}க Help`);
});
