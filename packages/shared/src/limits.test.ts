import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { limits } from "./limits";

test("the database allows as many website addresses as we say", () => {
  const file = new URL("../../db/supabase/schemas/bots.sql", import.meta.url);
  const number = readFileSync(file, "utf8").match(/cardinality\(allowed_domains\) <= (\d+)/)?.[1];
  expect(Number(number)).toBe(limits.websites);
});

test("the database allows as many questions in one chat as we say", () => {
  const file = new URL("../../db/supabase/schemas/chats.sql", import.meta.url);
  const number = readFileSync(file, "utf8").match(/visitor_message_count >= (\d+) then/)?.[1];
  expect(Number(number)).toBe(limits.chatQuestions);
});
