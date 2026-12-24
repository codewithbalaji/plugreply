import { expect, test } from "vitest";
import { greetingReply, isGreeting } from "./greeting";

test.each([
  "hi",
  "Hi!",
  "hiii",
  "hi?",
  "gm",
  "hlo",
  "thanx",
  "tq",
  "ok fine",
  "நன்றிங்க",
  "சரிங்க",
  "Hi 👋🏽 ❤️",
  "Hellooo 👋",
  "hey there",
  "Hello sir, good morning",
  "Good evening!!",
  "ok",
  "OK thanks",
  "Thank you so much",
  "thank u very much sir",
  "thanks for the help 🙏",
  "no thanks",
  "🙏",
  "नमस्ते",
  "नमस्ते जी",
  "आपका बहुत बहुत धन्यवाद",
  "ठीक है",
  "ठीक है, शुक्रिया!",
  "namaste ji",
  "bahut dhanyavaad",
  "theek hai",
  "shukriya bhai",
  "வணக்கம்",
  "ரொம்ப நன்றி",
  "மிக்க நன்றி!",
  "vanakkam",
  "Vanakkam anna",
  "romba nandri",
])("a greeting or thanks: %s", (message) => {
  expect(isGreeting(message)).toBe(true);
});

test.each([
  "",
  "?",
  "₹?? 🙏",
  "hi 🚚?",
  "hi ₹",
  "🙏?",
  "how are you",
  "hi, what is the price",
  "hello do you have silk sarees",
  "good morning, are you open?",
  "morning",
  "evening time?",
  "ok how much",
  "thanks, and delivery?",
  "sir",
  "help",
  "sari",
  "yes",
  "no",
  "hi 5",
  "नमस्ते, साड़ी का दाम क्या है",
  "ठीक है लेकिन कब मिलेगा",
  "namaste price kya hai",
  "வணக்கம், விலை என்ன",
  "vanakkam vilai enna",
  "hindi",
  "thanksgiving offer",
  `hi ${"hi ".repeat(100)}`,
])("not only a greeting: %s", (message) => {
  expect(isGreeting(message)).toBe(false);
});

test("one answer for all of them", () => {
  expect(greetingReply("Kaveri Crafts")).toBe(
    "Happy to help! Ask me anything about Kaveri Crafts.",
  );
});
