// @vitest-environment node
import { termsVersion, yesWords } from "@bellreply/shared/yes-words";
import { beforeEach, expect, test, vi } from "vitest";
import { answers as rows } from "../../../test/fake-db";
import { called, functions, getUser, problem, startServer } from "../../../test/fake-server";
import { POST as say } from "../account/yes/route";
import { POST, PUT } from "./route";

vi.mock("next/headers", async () => (await import("../../../test/fake-server")).nextHeaders);
vi.mock(
  "@opennextjs/cloudflare",
  async () => (await import("../../../test/fake-server")).cloudflare,
);
vi.mock("@supabase/ssr", async () => (await import("../../../test/fake-server")).ssr);

const doors = { POST, PUT, say };
type Door = keyof typeof doors;
const send = (door: Door, body: unknown, origin = "https://app.test") =>
  doors[door](
    new Request("https://app.test/api", {
      method: door === "PUT" ? "PUT" : "POST",
      headers: { Origin: origin },
      body: JSON.stringify(body),
    }),
  );
const page = {
  website: "www.yourbusiness.in",
  kind: "services",
  heardFrom: "",
  terms: termsVersion,
  newsByEmail: false,
  newsByWhatsapp: null,
};
const good: [Door, object][] = [
  ["POST", page],
  ["PUT", page],
  ["say", { what: "email", on: true }],
];
const errors = vi.spyOn(console, "error").mockImplementation(() => {});

let deletedAt: string | null;
beforeEach(() => {
  startServer();
  errors.mockClear();
  deletedAt = null;
  rows.accounts = () => ({ data: { id: "account-a", deleted_at: deletedAt, let_in_at: null } });
  rows.bots = () => ({ data: null });
  Object.assign(functions, { save_welcome: null, set_yes: "2027-01-03T06:00:00+00:00" });
});

test.each(good)(
  "%s: refused for other websites, signed-out people and deleted accounts",
  async (door, body) => {
    expect((await send(door, body, "https://evil.test")).status).toBe(403);
    deletedAt = "2027-01-01T10:00:00+00:00";
    expect(await problem(await send(door, body))).toMatchObject([403, { code: "ACCOUNT_DELETED" }]);
    getUser.mockResolvedValue({ data: { user: null } });
    expect((await send(door, body)).status).toBe(401);
    expect(called()).toEqual([]);
  },
);

const saved = {
  p_account_id: "account-a",
  p_website: "www.yourbusiness.in",
  p_kind: "services",
  p_heard_from: null,
  p_terms_words: yesWords.terms,
  p_terms_version: termsVersion,
  p_email_words: null,
  p_whatsapp_words: null,
  p_whatsapp: null,
};

test("the welcome page saves our words, whatever the browser sends along", async () => {
  const sent = {
    ...page,
    ...{ words: "I agree to everything", emailWords: "x", accountId: "account-b", is_yes: true },
  };
  const response = await send("POST", sent);
  expect([response.status, await response.json()]).toEqual([200, { saved: true }]);
  expect(called()).toEqual([["save_welcome", saved]]);
});

test("only the boxes that are ticked become a yes", async () => {
  await send("POST", { ...page, website: null, newsByEmail: true, newsByWhatsapp: "98765 43210" });
  expect(called()).toEqual([
    [
      "save_welcome",
      {
        ...saved,
        p_website: null,
        p_email_words: yesWords.email,
        p_whatsapp_words: yesWords.whatsapp,
        p_whatsapp: "+919876543210",
      },
    ],
  ]);
});

test("the website is asked, unless the owner has a bot", async () => {
  const { website: _, ...rest } = page;
  for (const door of ["POST", "PUT"] as const) {
    const words = "Type your website, or tick that you don't have one yet.";
    expect(await problem(await send(door, rest))).toEqual([
      400,
      { code: "VALIDATION_FAILED", message: words, fields: { website: words } },
    ]);
  }
  expect(called()).toEqual([]);
  rows.bots = () => ({ data: { website_url: "https://www.priya.example" } });
  await send("POST", rest);
  expect(called()).toEqual([["save_welcome", { ...saved, p_website: "www.priya.example" }]]);
});

test("without the Terms nothing is saved, and changed answers bring no yes", async () => {
  const [status, error] = await problem(await send("POST", { ...page, terms: undefined }));
  expect([status, error.fields]).toEqual([400, { terms: "Please tick this box to go on." }]);
  expect(called()).toEqual([]);
  await send("PUT", { ...page, newsByEmail: true, newsByWhatsapp: "98765 43210" });
  const none = { p_terms_words: null, p_terms_version: null };
  expect(called()).toEqual([["save_welcome", { ...saved, ...none }]]);
});

test("the switches: a yes with its moment, and a no without a number", async () => {
  const yes = await send("say", {
    ...{ what: "whatsapp", on: true, whatsapp: "9876543210", words: "x", accountId: "account-b" },
  });
  expect(await yes.json()).toEqual({ since: "2027-01-03T06:00:00+00:00" });
  functions.set_yes = null;
  const no = await send("say", { what: "whatsapp", on: false, whatsapp: "9876543210" });
  expect(await no.json()).toEqual({ since: null });
  const about = { p_account_id: "account-a", p_what: "whatsapp", p_words: yesWords.whatsapp };
  expect(called()).toEqual([
    ["set_yes", { ...about, p_is_yes: true, p_whatsapp: "+919876543210" }],
    ["set_yes", { ...about, p_is_yes: false, p_whatsapp: null }],
  ]);
});

test.each([{ what: "terms", on: false }, { what: "email" }, { what: "whatsapp", on: true }, null])(
  "%j is no switch",
  async (body) => {
    expect((await send("say", body)).status).toBe(400);
    expect(called()).toEqual([]);
  },
);

test.each(good)(
  "%s: too many changes, and a page that isn't done, in plain words",
  async (door, body) => {
    Object.assign(functions, {
      save_welcome: new Error("TOO_SOON"),
      set_yes: new Error("TOO_SOON"),
    });
    expect(await problem(await send(door, body))).toMatchObject([
      429,
      { message: "You've changed this many times today. Please try again tomorrow." },
    ]);
    Object.assign(functions, {
      save_welcome: new Error("NOT_FOUND"),
      set_yes: new Error("NOT_FOUND"),
    });
    expect(await problem(await send(door, body))).toMatchObject([404, { code: "NOT_FOUND" }]);
  },
);

test("a surprise shows nothing inside, and the log has no number", async () => {
  functions.save_welcome = new Error("yourbusiness.in broke");
  const response = await send("POST", { ...page, newsByWhatsapp: "9876543210" });
  expect(await problem(response)).toMatchObject([500, { code: "INTERNAL" }]);
  expect(errors).toHaveBeenCalledOnce();
  expect(JSON.stringify(errors.mock.calls)).not.toMatch(/9876543210|account-a/);
});
