import { expect, test } from "vitest";
import { botLook, botRules, defaultLook, defaultRules, readLook, readRules } from "./bot-settings";

test("the ready-made values are valid themselves", () => {
  expect(botLook.parse(defaultLook)).toEqual(defaultLook);
  expect(botRules.parse(defaultRules)).toEqual(defaultRules);
});

test.each([[{}], [null], [undefined], ["text"], [7], [[]], [["a"]]])(
  "a bot that saved %j has the ready-made look and rules",
  (saved) => {
    expect(readLook(saved)).toEqual(defaultLook);
    expect(readRules(saved)).toEqual(defaultRules);
  },
);

test("only the wrong values fall back, and unknown ones are dropped", () => {
  const saved = {
    color: "red; background: url(https://evil.example)",
    logoUrl: "https://evil.example/logo.png",
    welcome: "  Vanakkam!  ",
    suggestions: ["a", "b", "c", "d"],
    position: "left",
    buttonText: "x".repeat(21),
    theme: "black",
    design: "Bold",
    extra: 1,
  };
  expect(readLook(saved)).toEqual({ ...defaultLook, welcome: "Vanakkam!", position: "left" });
  const rules = { tone: "rude", avoidTopics: ["politics"], unknownReply: " ", leadRequired: "yes" };
  expect(readRules(rules)).toEqual({ ...defaultRules, avoidTopics: ["politics"] });
});

test("light or dark: a look from before we asked is like the visitor's phone", () => {
  const { theme: _, ...before } = defaultLook;
  expect(readLook(before).theme).toBe("auto");
  for (const theme of ["auto", "light", "dark"]) expect(readLook({ theme }).theme).toBe(theme);
});

test("the design: a look from before there were four is Classic", () => {
  const { design: _, ...before } = defaultLook;
  expect(readLook(before)).toEqual(defaultLook);
  for (const design of ["classic", "clean", "friendly", "bold"]) {
    expect(readLook({ design }).design).toBe(design);
  }
  for (const design of [null, 4, "", "own", ["bold"], "bold;color:red"]) {
    expect(readLook({ design }).design).toBe("classic");
  }
});

test.each([
  ["+919876543210", true],
  ["+915876543210", false],
  ["9876543210", false],
  ["+9198765432100", false],
  ["+919876543210?text=x", false],
  [null, true],
])("the WhatsApp number %s", (whatsappNumber, ok) => {
  expect(readRules({ whatsappNumber }).whatsappNumber).toBe(ok ? whatsappNumber : null);
});

test("the email is empty until the owner gives one", () => {
  expect(defaultRules.contactEmail).toBeNull();
  expect(readRules({ contactEmail: "shop@a.example" }).contactEmail).toBe("shop@a.example");
  expect(readRules({ contactEmail: "shop@a.example?bcc=x@y.z" }).contactEmail).toBeNull();
});
