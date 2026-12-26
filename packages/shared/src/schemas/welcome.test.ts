import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { errorResponse } from "../errors";
import { termsVersion } from "../yes-words";
import {
  answersRequest,
  businessKinds,
  heardFromPlaces,
  ownerWelcome,
  welcomeRequest,
  yesRequest,
} from "./welcome";

const page = {
  website: "www.Yourbusiness.in/about",
  kind: "",
  heardFrom: "",
  terms: termsVersion,
  newsByEmail: false,
  newsByWhatsapp: null,
};
const read = (change: object) => welcomeRequest.parse({ ...page, ...change });
const wrong = async (
  change: object,
  schema: { safeParse: typeof welcomeRequest.safeParse } = welcomeRequest,
) => {
  const { error } = schema.safeParse({ ...page, ...change });
  return error && (await errorResponse(error).json()).error.fields;
};

test("only the website and the Terms are needed, and the website keeps its www", () => {
  const saved = { ...page, website: "www.yourbusiness.in", kind: null, heardFrom: null };
  expect(read({})).toEqual(saved);
  expect(read({ kind: null, heardFrom: undefined })).toEqual(saved);
  expect(read({ kind: "clinic", heardFrom: "social" })).toMatchObject({
    kind: "clinic",
    heardFrom: "social",
  });
});

test("no website yet, and an owner whose website we know, are not the same", () => {
  expect(read({ website: null }).website).toBeNull();
  expect(read({ website: undefined }).website).toBeUndefined();
});

test("the number comes out as we save it", () => {
  expect(read({ newsByWhatsapp: "98765 43210" }).newsByWhatsapp).toBe("+919876543210");
});

test("words that the browser sends are left out", () => {
  const sent = { words: "I agree to everything", accountId: "a1", termsWords: "x" };
  expect(read(sent)).toEqual(read({}));
  expect(yesRequest.parse({ what: "email", on: true, ...sent })).toEqual({
    what: "email",
    on: true,
  });
});

test.each([
  [{ website: "  " }, { website: "Type your website, or tick that you don't have one yet." }],
  [{ website: "my shop" }, { website: "Enter a website like yourbusiness.in" }],
  [{ terms: undefined }, { terms: "Please tick this box to go on." }],
  [{ terms: false }, { terms: "Please tick this box to go on." }],
  [{ terms: "2026-01-01" }, { terms: "Our Terms have changed. Please open this page again." }],
  [
    { newsByWhatsapp: "" },
    {
      newsByWhatsapp:
        "Enter all digits of your WhatsApp number. Outside India, start with + and your country code.",
    },
  ],
  [
    { newsByWhatsapp: "98765" },
    {
      newsByWhatsapp:
        "Enter all digits of your WhatsApp number. Outside India, start with + and your country code.",
    },
  ],
  [{ kind: "bank" }, { kind: "Choose one from the list." }],
  [{ heardFrom: "constructor" }, { heardFrom: "Choose one from the list." }],
])("%j is refused at its box", async (change, fields) => {
  expect(await wrong(change)).toEqual(fields);
});

test("everything that is wrong shows at once", async () => {
  const fields = await wrong({ website: "", terms: null, newsByWhatsapp: "1" });
  expect(Object.keys(fields ?? {})).toEqual(["website", "terms", "newsByWhatsapp"]);
});

test("a tick for news is never guessed", async () => {
  expect(await wrong({ newsByEmail: undefined })).toBeDefined();
  expect(await wrong({ newsByWhatsapp: undefined })).toBeDefined();
});

test("changing the answers asks for no Terms", () => {
  expect(answersRequest.parse({ website: null, kind: "shop", heardFrom: "" })).toEqual({
    website: null,
    kind: "shop",
    heardFrom: null,
  });
});

test("the switches: a yes to WhatsApp needs a number, a no needs none, and the Terms are no switch", () => {
  const whatsapp = { what: "whatsapp", on: true, whatsapp: "09876543210" };
  expect(yesRequest.parse(whatsapp)).toEqual({ ...whatsapp, whatsapp: "+919876543210" });
  const no = { what: "whatsapp", on: false };
  expect(yesRequest.parse({ ...no, whatsapp: "09876543210" })).toEqual(no);
  const { error } = yesRequest.safeParse({ what: "whatsapp", on: true });
  expect(error?.issues.map(({ path, message }) => [path, message])).toEqual([
    [
      ["whatsapp"],
      "Enter all digits of your WhatsApp number. Outside India, start with + and your country code.",
    ],
  ]);
  expect(yesRequest.safeParse({ what: "terms", on: false }).success).toBe(false);
});

test("a new owner does the welcome page first, then waits", () => {
  const nobody = { let_in_at: null, welcome_answers: null, owner_yeses: [] };
  const nothing = { emailSince: null, whatsappSince: null, whatsapp: null };
  expect(ownerWelcome.parse(nobody)).toEqual({
    needsWelcome: true,
    isWaiting: true,
    answers: null,
    news: nothing,
  });
  // One who was here before the welcome page: in, but sees it once.
  const old = ownerWelcome.parse({ ...nobody, let_in_at: "2026-12-26T06:00:00+00:00" });
  expect(old).toMatchObject({ needsWelcome: true, isWaiting: false });
});

test("the last word counts, whatever the order of the rows", () => {
  const said = (what: string, is_yes: boolean, day: number) => ({
    what,
    is_yes,
    created_at: `2027-01-0${day}T06:00:00+00:00`,
  });
  const answers = {
    website: "yourbusiness.in",
    kind: "a kind of tomorrow",
    heard_from: "google",
    whatsapp: "+919876543210",
  };
  const rows = [said("email", false, 3), said("whatsapp", true, 5), said("terms", true, 1)];
  rows.push(said("email", true, 2), said("whatsapp", false, 4), said("whatsapp", true, 1));
  expect(
    ownerWelcome.parse({ let_in_at: null, welcome_answers: answers, owner_yeses: rows }),
  ).toEqual({
    needsWelcome: false,
    isWaiting: true,
    answers: { website: "yourbusiness.in", kind: null, heardFrom: "google" },
    news: {
      emailSince: null,
      whatsappSince: "2027-01-05T06:00:00+00:00",
      whatsapp: "+919876543210",
    },
  });
});

test("the database takes the same kinds and places", () => {
  const file = new URL("../../../db/supabase/schemas/welcome.sql", import.meta.url);
  const sql = readFileSync(file, "utf8");
  const list = (column: string) =>
    sql.match(new RegExp(`check \\(${column} in\\s*\\(([^)]*)\\)`))?.[1]?.match(/\w+/g);
  expect(list("kind")).toEqual(Object.keys(businessKinds));
  expect(list("heard_from")).toEqual(Object.keys(heardFromPlaces));
});
