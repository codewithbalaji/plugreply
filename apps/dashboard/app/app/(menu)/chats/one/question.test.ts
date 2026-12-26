import { faqRequest } from "@bellreply/shared/schemas/faqs";
import { expect, test } from "vitest";
import { withoutContact } from "./question";

test.each([
  ["Call me on 9876543210, is COD there?", "Call me on, is COD there?"],
  ["+91 98765 43210 is COD there?", "is COD there?"],
  ["+45 32 12 34 56 is COD there?", "is COD there?"],
  ["+683 4002 1 is COD there?", "is COD there?"],
  ["(+91) 98765-43210 COD?", "COD?"],
  ["COD? 0 98765.43210", "COD?"],
  ["COD? 9 8 7 6 5 4 3 2 1 0", "COD?"],
  ["क्या COD है? ९८७६५ ४३२१०", "क्या COD है?"],
  ["COD உண்டா? ௯௮௭௬௫-௪௩௨௧௦", "COD உண்டா?"],
  ["Is COD there? priya.r+shop@gmail.com", "Is COD there?"],
  ["Write to priya @ gmail.com please", "Write to please"],
  ["Pay priya@okaxis or 9876543210@ybl?", "Pay or?"],
  ["Is COD\nthere?\r\n\r\nFor Leh", "Is COD there? For Leh"],
  ["9876543210", ""],
])("%j becomes %j", (typed, filled) => {
  expect(withoutContact(typed)).toBe(filled);
});

test.each([
  "Is the 12 inch lamp @ 500 or ₹1,500?",
  "Is it there by 24-12-2026?",
  "Between 10,000 and 20,000 rupees, for PIN 600001?",
])("%j stays", (question) => {
  expect(withoutContact(question)).toBe(question);
});

test("a long one is cut between two letters, and can be saved", () => {
  const long = withoutContact(`${"a".repeat(299)}கொ and more`);
  expect(long).toBe("a".repeat(299));
  for (const letter of ["கொ", "👨‍👩‍👧", "क्षि"]) {
    const cut = withoutContact(letter.repeat(250));
    expect(cut.length % letter.length).toBe(0);
    expect(cut.length).toBeGreaterThan(200);
    const saved = { sourceId: crypto.randomUUID(), question: cut, answer: "Yes." };
    expect(faqRequest.safeParse(saved).success).toBe(true);
  }
});
