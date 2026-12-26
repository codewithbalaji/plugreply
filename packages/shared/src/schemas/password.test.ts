import { expect, test } from "vitest";
import { newPassword } from "./password";

test.each([
  ["123456789", "Use at least 10 letters or numbers."],
  ["", "Use at least 10 letters or numbers."],
  ["🙂".repeat(9), "Use at least 10 letters or numbers."], // 18 for JavaScript, 9 for Supabase
  ["blue mango train", undefined],
  ["a".repeat(72), undefined],
  ["a".repeat(73), "This password is too long. Please use a shorter one."],
  ["த".repeat(25), "This password is too long. Please use a shorter one."], // 75 bytes
])("the password %s", (password, words) => {
  expect(newPassword.safeParse(password).error?.issues[0]?.message).toBe(words);
});
