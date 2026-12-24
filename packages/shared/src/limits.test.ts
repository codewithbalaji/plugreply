import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { limits } from "./limits";

test("the database allows as many website addresses as we say", () => {
  const sql = ["bots", "knowledge"]
    .map((name) => new URL(`../../db/supabase/schemas/${name}.sql`, import.meta.url))
    .map((file) => readFileSync(file, "utf8"))
    .join("");
  const numbers = /cardinality\((?:allowed_domains\) <=|v_websites\) >=) (\d+)/g;
  const found = [...sql.matchAll(numbers)].map(([, number]) => Number(number));
  expect(found).toEqual([limits.websites, limits.websites]);
});

test("the database allows as many questions in one chat as we say", () => {
  const file = new URL("../../db/supabase/schemas/chats.sql", import.meta.url);
  const number = readFileSync(file, "utf8").match(/visitor_message_count >= (\d+) then/)?.[1];
  expect(Number(number)).toBe(limits.chatQuestions);
});
