import { expect, test } from "vitest";
import { searchFor, searchWords } from "./search-words";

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

test.each([
  "what is your email id",
  "What's your Email ID?",
  "email id",
  "mail id",
  "e-mail id",
  "e mail id",
  "email-id please",
  "emailid",
  "mailid",
  "gmail id",
  "gmailid",
  "ur mail ids",
  "mail id enna",
  "unga mail id enna",
  "unga email id sollunga",
  "email id kya hai",
  "aapka mail id batao",
  "email or email id?",
])("%s: only the word email", (question) => {
  expect(searchWords(question)).toBe("email");
});

test.each([
  ["which email id for complaints", "email complaints"],
  ["where is my order id", "order id"],
  ["id", "id"],
  ["do you need id proof", "id proof"],
  ["do you print id cards", "print id cards"],
  ["can i email id proof", "email id proof"],
  ["can i mail id-cards", "mail id cards"],
  ["is the mail identical", "mail identical"],
  ["hotmail id", "hotmail id"],
  ["can you mail it", "mail"],
  ["what is your email", "email"],
])("%s: every other id stays", (question, words) => {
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

test("the question before helps the meaning, and its words stay out of the way", () => {
  const visitor = (text: string) => ({ from: "visitor" as const, text });
  const bot = { from: "bot" as const, text: "Yes, we have silk sarees." };
  expect(searchFor("What are your timings?", [visitor("Do you deliver?"), bot])).toEqual({
    meaning: "Do you deliver?\nWhat are your timings?",
    words: "timings",
  });
  // Nothing to search for in the new question alone.
  expect(searchFor("how much is it?", [visitor("Do you have the swan lamp?"), bot])).toEqual({
    meaning: "Do you have the swan lamp?\nhow much is it?",
    words: "swan lamp",
  });
  // A greeting says nothing, also between two questions.
  expect(searchFor("What are your timings?", [visitor("hi"), bot]).meaning).toBe(
    "What are your timings?",
  );
  const chat = [visitor("Swan lamp?"), bot, visitor("Thanks!"), bot];
  expect(searchFor("how much is it?", chat).words).toBe("swan lamp");
  expect(searchFor("Silk?", [])).toEqual({ meaning: "Silk?", words: "silk" });
  // Only the words change: the meaning is what the visitor wrote.
  expect(searchFor("what is your email id", [visitor("who is the owner"), bot])).toEqual({
    meaning: "who is the owner\nwhat is your email id",
    words: "email",
  });
});
