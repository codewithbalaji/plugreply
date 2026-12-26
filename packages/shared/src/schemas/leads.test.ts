import { expect, test } from "vitest";
import { errorResponse } from "../errors";
import { consentText, leadRequest } from "./leads";

const form = { phone: "98765 43210", consentText: consentText("Priya Sarees"), consent: true };
const read = (change: object) => leadRequest.parse({ ...form, ...change });
const wrong = async (change: object) => {
  const { error } = leadRequest.safeParse({ ...form, ...change });
  return error && (await errorResponse(error).json()).error.fields;
};

test("a form comes out the way it is saved", () => {
  expect(read({ name: " Priya\n S\u0000 ", email: " priya@example.com " })).toEqual({
    name: "Priya S",
    phone: "+919876543210",
    email: "priya@example.com",
    consentText: "By sharing, you agree that Priya Sarees may contact you about your question.",
    consent: true,
  });
});

test("an empty box is the same as one that is left out", () => {
  expect(read({ name: "  ", email: "" })).toMatchObject({ name: null, email: null });
  expect(read({ email: null })).toMatchObject({ name: null, email: null });
  expect(read({ phone: "", email: "p@example.com" })).toMatchObject({ phone: null });
});

test.each([
  "\u200d\u200c",
  "\u3164",
  "\uffa0 \u1160",
  "\u2800",
  "\ufe0f",
  "\u0000\ud83d",
  "\u202e",
])("a name that nobody can see is empty: %j", (name) => {
  expect(read({ name }).name).toBeNull();
});

test("names in Hindi and Tamil stay whole, and signs that nobody sees go", () => {
  expect(read({ name: "लक्ष्\u200dमी" }).name).toBe("लक्ष्\u200dमी");
  expect(read({ name: "பிரியா" }).name).toBe("பிரியா");
  expect(read({ name: "Priya\u202e\u200b" }).name).toBe("Priya");
  expect(read({ name: "<img src=x>" }).name).toBe("<img src=x>"); // shown as text, never as code
});

test.each([
  [
    { phone: "98765" },
    { phone: "Enter all digits. Outside India, start with + and your country code." },
  ],
  [{ phone: "", email: "" }, { phone: "Fill in your phone number or your email." }],
  [{ phone: undefined }, { phone: "Fill in your phone number or your email." }],
  [{ email: "priya@" }, { email: "Enter an email like name@gmail.com" }],
  [{ name: "x".repeat(81) }, { name: "Use 80 letters or fewer." }],
])("%j is refused at its box", async (change, fields) => {
  expect(await wrong(change)).toEqual(fields);
});

test.each([
  ["no yes", { consent: false }],
  ["a yes left out", { consent: undefined }],
  ["other words than ours", { consentText: "I agree to nothing." }],
  ["no words", { consentText: "" }],
  ["a bot of its own", { botId: "7b1c6d1e-3f5a-4c7e-9d2b-1a2b3c4d5e6f" }],
  ["an endless email", { email: `${"x".repeat(250)}@example.com` }],
  ["an endless number", { phone: "9".repeat(5000) }],
])("a form with %s is refused", async (_name, change) => {
  expect(await wrong(change)).toBeDefined();
});

test("the longest business name fits in the sentence", () => {
  const text = consentText("🙂".repeat(60));
  expect(read({ consentText: text }).consentText).toBe(text);
});
