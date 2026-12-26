import type { Match } from "@plugreply/db/functions";
import type { PromptInput } from "@plugreply/shared/prompt";
import { defaultRules, readRules } from "@plugreply/shared/schemas/bot-settings";
import { afterEach, expect, test, vi } from "vitest";
import { sourcesOf } from "../src/answer";
import { contactLinks, fallbackText } from "../src/fallback";
import { warmUp } from "../src/warm-up";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const page = (sourceId: string, content: string, heading = ""): Match => ({
  ...{ chunkId: 1, sourceId, url: null, heading, content },
  ...{ similarity: 0.7, keywordMatch: false, score: 0.03 },
});
const shop = {
  businessName: "Kaveri Crafts",
  contact: { whatsapp: "+919876543210", email: "owner@yourshop.in" },
} as PromptInput;
const pages = [
  page("about", "Kaveri Crafts makes sarees in Madurai since 1998."),
  page("delivery", "Orders reach Chennai in 3 to 5 days. Delivery costs ₹80.", "Delivery"),
  page("returns", "Send it back within 7 days. We refund the money.", "Returns"),
  page("delivery", "Free delivery above ₹1,500.", "Free delivery"),
  page("blog", "Delivery in 5 days, says our blog."),
];

test.each<[string, string, string[]]>([
  ["one page", "Delivery to Chennai takes 3 to 5 days and costs ₹80.", ["delivery"]],
  [
    "two pages, and not the one that only repeats",
    "Delivery to Chennai takes 3 to 5 days. You can send it back within 7 days for a refund.",
    ["returns", "delivery"], // most of its words first
  ],
  ["two pieces of one page", "Delivery costs ₹80, and is free above ₹1,500.", ["delivery"]],
  ["Hindi from an English page", "चेन्नई में डिलीवरी 3 से 5 दिन में, ₹80 में।", ["delivery"]],
  ["Hindi without a number", "हाँ, हम साड़ियाँ बनाते हैं।", ["about"]],
  ["the owner's own number, which is no page", "WhatsApp us at +919876543210.", []],
])("where an answer comes from: %s", (_, answer, sources) => {
  expect(sourcesOf(answer, pages, shop)).toEqual(sources);
});

test("never more than 3 pages, also for a list from everywhere", () => {
  const names = ["silk", "cotton", "linen", "wool"];
  const all = names.map((name) => page(name, name));
  expect(sourcesOf(names.join(", "), all, shop)).toEqual(["silk", "cotton", "linen"]);
});

test("the buttons open WhatsApp and the visitor's mail program", () => {
  const rules = readRules({ whatsappNumber: "+919876543210", contactEmail: "a.b+c@yourshop.in" });
  expect(contactLinks(rules)).toEqual({
    whatsapp: "https://wa.me/919876543210",
    email: "mailto:a.b+c@yourshop.in",
  });
  expect(contactLinks(defaultRules)).toEqual({ whatsapp: null, email: null });
});

const cannot = "I can't answer right now.";
test.each([
  ["not_found", "I'm not sure about that.", "Please try asking in other words."],
  ["limit_reached", cannot, "Please try again later."],
  ["ai_unavailable", cannot, "Please try again later."],
] as const)(
  "%s: it says what happened, and names a button only when there is one",
  (reason, what, alone) => {
    const email = { ...defaultRules, contactEmail: "a@b.in" };
    const whatsapp = { ...defaultRules, whatsappNumber: "+919876543210" };
    for (const rules of [email, whatsapp]) {
      expect(fallbackText(rules, reason)).toBe(`${what} You can ask us directly.`);
    }
    expect(fallbackText(defaultRules, reason)).toBe(`${what} ${alone}`);
    // The owner's words stay, with and without a button.
    const own = { unknownReply: "Please call the shop." };
    for (const rules of [email, defaultRules]) {
      expect(fallbackText({ ...rules, ...own }, reason)).toBe("Please call the shop.");
    }
  },
);

test("the warm-up runs to its end without what Cloudflare forbids while a Worker starts", async () => {
  const never = () => {
    throw new Error("not while the Worker starts");
  };
  for (const name of ["fetch", "setTimeout"]) vi.stubGlobal(name, never);
  vi.spyOn(crypto, "randomUUID").mockImplementation(never);
  vi.spyOn(crypto, "getRandomValues").mockImplementation(never);
  expect(await warmUp()).toBe('{"event":"done","data":{"counted":true}}');
});
