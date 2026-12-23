import { expect, test } from "vitest";
import { runWords } from "./learning-words";

test("a website without room for our button gets the same words as in the form", () => {
  expect(runWords("google_site").help).toMatch(/doesn't work on websites made with Google Sites/);
  expect(runWords("free_wix").help).toMatch(/doesn't work on free Wix websites/);
});

test("an almost empty website isn't blamed on the address alone", () => {
  expect(runWords("nothing_read").help).toMatch(/almost no words/);
});

test("a code from a newer worker still says something", () => {
  expect(runWords("new_code").title).toBe("Learning stopped early");
});
