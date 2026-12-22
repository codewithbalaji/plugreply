import { expect, test } from "vitest";
import { searchWords } from "./search-words";

test.each([
  ["What is the delivery charge to Chennai?", "delivery charge chennai"],
  ["Do you have a RED saree under ₹1,299?", "red saree 1 299"],
  ["डिलीवरी कितने दिन में होगी?", "डिलीवरी दिन"],
  ["டெலிவரி எத்தனை நாள் ஆகும்?", "டெலிவரி நாள்"],
  ["bhai delivery kitne din mein hogi", "bhai delivery din"],
  ["delivery evlo naal aagum", "delivery naal"],
  ["saree saree Saree", "saree"],
])("%s", (question, words) => {
  expect(searchWords(question)).toBe(words);
});

test("nothing in it is a command to Postgres", () => {
  expect(searchWords(`"silk saree" OR -cotton & (gift | lamp):* <-> 'box' \\`)).toBe(
    "silk saree cotton gift lamp box",
  );
});

test.each(["", "???", "what is this", 'or - "', "क्या है", "😀"])("%j leaves nothing", (question) => {
  expect(searchWords(question)).toBe("");
});
