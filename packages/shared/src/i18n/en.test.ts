import { expect, test } from "vitest";
import { defaultLook } from "../schemas/bot-settings";
import { words } from "./en";

test("visitors read plain words only", () => {
  // From docs/01, "Words used in the product".
  const never =
    /shopper|assistant|agent|knowledge|crawl|index|embed|token|session|fallback|domain|origin|\bstore\b|\bshop\b|api|error/i;
  expect(Object.values(words).filter((text) => never.test(String(text)))).toEqual([]);
});

test("the ready-made welcome is the same as the bot's", () => {
  expect(words.welcome).toBe(defaultLook.welcome);
});
