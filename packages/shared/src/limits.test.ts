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

test("the database allows as many enquiries as we say, and texts as long", () => {
  const file = new URL("../../db/supabase/schemas/chats.sql", import.meta.url);
  const sql = readFileSync(file, "utf8");
  const number = (pattern: RegExp) => Number(sql.match(pattern)?.[1]);
  expect(number(/v_tries >= (\d+) then/)).toBe(limits.leadTries);
  expect(number(/l\.created_at > now\(\) - interval '24 hours'\) >= (\d+) then/)).toBe(
    limits.leadsPerBot,
  );
  expect(number(/cross join generate_series\(1, (\d+)\) n\n/)).toBe(limits.leadEmails);
  const outbox = new URL("../../db/supabase/schemas/outbox.sql", import.meta.url);
  const last = readFileSync(outbox, "utf8").match(/a\.dedupe_key like '%:(\d+)'/)?.[1];
  expect(Number(last)).toBe(limits.leadEmails);
  expect(number(/name text check \(char_length\(name\) <= (\d+)\)/)).toBe(limits.leadName);
  expect(number(/email text check \(char_length\(email\) <= (\d+)\)/)).toBe(limits.email);
  expect(number(/char_length\(consent_text\) <= (\d+)\)/)).toBe(limits.consentText);
});

test("Supabase asks for passwords as long as we say", () => {
  const file = new URL("../../db/supabase/config.jsonc", import.meta.url);
  const number = readFileSync(file, "utf8").match(/"minimum_password_length": (\d+)/)?.[1];
  expect(Number(number)).toBe(limits.passwordLetters);
  // The code behind each link: a shorter one can be guessed (config.jsonc says how).
  expect(readFileSync(file, "utf8")).toContain('"otp_length": 10,');
});

test("an owner can keep a deleted account for as many days as we say", () => {
  const read = (name: string) =>
    readFileSync(new URL(`../../db/supabase/schemas/${name}.sql`, import.meta.url), "utf8");
  const last = read("outbox").match(/c\.deleted_at \+ interval '(\d+) days'/)?.[1];
  const over = read("deleting").match(/::date \+ (\d+) \+ 1\)::timestamp/)?.[1];
  expect([Number(last), Number(over)]).toEqual([limits.keepDays, limits.keepDays]);
});
