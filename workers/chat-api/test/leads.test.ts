import { env as bindings } from "cloudflare:workers";
import { limits } from "@bellreply/shared/limits";
import type { LeadForm } from "@bellreply/shared/schemas/chat";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { type Pass, sessionPasses } from "../src/session-pass";
import type { SpeedLimits } from "../src/speed-limits";
import {
  botRow,
  dev,
  errorCode,
  fakeBinding,
  fakeEdge,
  ids,
  inOneMinute,
  newKey,
  open,
  send,
  withWaiting,
} from "./fakes";

const lines: string[] = [];
const errors: string[] = [];
beforeEach(() => {
  lines.length = 0;
  errors.length = 0;
  for (const level of ["log", "error", "warn", "info", "debug"] as const) {
    vi.spyOn(console, level).mockImplementation((...all) => {
      const line = all.map(String).join(" ");
      lines.push(line);
      if (level === "error") errors.push(line);
    });
  }
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const passes = sessionPasses(dev.SESSION_SIGNING_KEY);
const sentence = "By sharing, you agree that Kaveri Crafts may contact you about your question.";
const visitor = (more: Partial<Pass> = {}): Pass => ({
  botId: ids.bot,
  accountId: ids.account,
  conversationId: crypto.randomUUID(), // the speed limit of each test is its own
  visitorId: ids.visitor,
  origin: "https://yourshop.in",
  isPreview: false,
  consentText: sentence,
  ...more,
});
const form = {
  name: " Priya  Raman ",
  phone: "098765 43210",
  email: "priya@example.com",
  consentText: sentence,
  consent: true,
};
const ip = "203.0.113.77";
const where = "/api/v1/leads";
const later = "We can't take your details right now. Please try again later.";
const tryAgain = "We couldn't send your details. Please try again.";

async function submit(body: unknown = form, pass = visitor(), place = {}) {
  const { token } = await passes.make(pass);
  return send(where, { headers: { Authorization: `Bearer ${token}` }, body, ip }, place);
}
/** How the database says no: `raise exception 'CODE'`. */
const raise = (message: string) => () =>
  Response.json({ code: "P0001", message, details: null, hint: null }, { status: 400 });
const errorOf = async (response: Response) =>
  (await response.json<{ error: Record<string, unknown> }>()).error;

// ---- The form's setting, with the pass ----

const visit = {
  publicKey: newKey(),
  origin: "https://yourshop.in",
  pageUrl: "https://yourshop.in/",
  visitorId: ids.visitor,
  turnstileToken: "human",
};
async function openChat(bot = {}, body: object = visit, headers = {}) {
  fakeEdge({ resolve_bot: () => Response.json([{ ...botRow, ...bot }]) });
  const response = await send("/api/v1/session", { body, headers });
  expect(response.status).toBe(200);
  return response.json<{ token: string; leadForm?: LeadForm }>();
}

test.each([
  ["start", { leadMode: "start" }],
  ["after_3", { leadMode: "after_3" }],
  ["when_stuck", { leadMode: "when_stuck" }],
  ["when_stuck", {}],
  ["when_stuck", { leadMode: "nonsense" }],
])("the window is told: %s, for %j", async (when, rules) => {
  expect((await openChat({ rules })).leadForm).toEqual({ when, consentText: sentence });
});

test("'visitors must fill it in' changes nothing", async () => {
  const { leadForm } = await openChat({ rules: { leadMode: "start", leadRequired: true } });
  expect(leadForm).toEqual({ when: "start", consentText: sentence });
});

test("no form when the owner turned it off, or in a try-out", async () => {
  expect(await openChat({ rules: { leadMode: "off" } })).not.toHaveProperty("leadForm");
  const { turnstileToken: _, ...noToken } = visit;
  const tryOut = { ...noToken, origin: dev.APP_URL, preview: true };
  const answer = await openChat({ rules: { leadMode: "start" } }, tryOut, {
    Authorization: "Bearer owners-token",
  });
  expect(answer).not.toHaveProperty("leadForm");
});

// The database counts an emoji as one letter, JavaScript as two.
test.each([
  ["the longest", "அ".repeat(limits.storeName)],
  ["the longest, of emojis", "🪔".repeat(limits.storeName)],
  ["with line ends", "Kaveri\r\nCrafts\u2028Chennai"],
  ["with signs", `Tom & "Jerry's" <img src=x onerror=alert(1)> $& $1`],
  ["with control signs", "Kaveri\u0007\u001b Crafts"],
  ["only a line end", "\n"],
])("the sentence for a name %s comes back and is taken", async (_, store_name) => {
  const { token, leadForm } = await openChat({ store_name });
  const edge = fakeEdge();
  const response = await send(where, {
    headers: { Authorization: `Bearer ${token}` },
    body: { ...form, consentText: leadForm?.consentText },
  });
  expect(response.status).toBe(200);
  expect(edge.to("save_lead")[0]?.body.p_consent_text).toBe(leadForm?.consentText);
  expect(leadForm?.consentText).not.toMatch(/\p{Cc}/u);
});

// ---- Saving ----

test("an enquiry is saved for the chat of the pass, clean, and with the sentence", async () => {
  const edge = fakeEdge();
  const binding = fakeBinding();
  const pass = visitor();
  const response = await submit(form, pass, { AI: binding.AI });
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("access-control-allow-origin")).toBeNull();
  expect(await response.json()).toEqual({ saved: true });
  // The only calls: nothing is counted as a message, and the AI hears nothing.
  expect(edge.calls.map(({ name, body }) => [name, body])).toEqual([
    [
      "save_lead",
      {
        p_account_id: ids.account,
        p_bot_id: ids.bot,
        p_conversation_id: pass.conversationId,
        p_name: "Priya Raman",
        p_phone: "+919876543210",
        p_email: "priya@example.com",
        p_consent_text: sentence,
      },
    ],
    ["alerts_to_queue", {}],
  ]);
  expect(binding.asked).toEqual([]);
});

// ---- The email about it ----

const alertId = "55555555-5555-4555-8555-555555555555";
const emailWaits = { alerts_to_queue: () => Response.json([alertId]) };

test("the email about it goes into the learning queue, by number only", async () => {
  const sendBatch = vi.fn(async (_messages: unknown) => {});
  fakeEdge(emailWaits);
  expect((await submit(form, visitor(), { LEARN_QUEUE: { sendBatch } })).status).toBe(200);
  expect(sendBatch.mock.calls).toEqual([[[{ body: { type: "alert", alertId } }]]]);

  fakeEdge(); // Free, or the sixth of the day: no email waits
  expect((await submit(form, visitor(), { LEARN_QUEUE: { sendBatch } })).status).toBe(200);
  fakeEdge({ ...emailWaits, save_lead: raise("TOO_SOON") });
  expect((await submit(form, visitor(), { LEARN_QUEUE: { sendBatch } })).status).toBe(429);
  expect(sendBatch).toHaveBeenCalledOnce();
});

test("when the email can't be queued, the enquiry is saved all the same", async () => {
  const full = () => Promise.reject(new Error(private_));
  for (const [changes, place] of [
    [emailWaits, { LEARN_QUEUE: { sendBatch: full } }],
    [emailWaits, { LEARN_QUEUE: undefined }], // no queue at all
    [{ alerts_to_queue: full }, {}],
    [{ alerts_to_queue: () => Response.json({ message: private_ }, { status: 500 }) }, {}],
  ] as const) {
    errors.length = 0;
    fakeEdge(changes);
    const response = await submit(form, visitor(), place);
    expect([response.status, await response.json()]).toEqual([200, { saved: true }]);
    expect(errors.map((line) => JSON.parse(line))).toMatchObject([
      { event: "later_failed", work: "enquiry_email" },
    ]);
  }
  expect(lines.join("\n")).not.toMatch(/priya|98765/i);

  // The visitor doesn't wait for the queue.
  fakeEdge(emailWaits);
  let answer = () => {};
  const slow = new Promise<void>((resolve) => {
    answer = resolve;
  });
  const { token } = await passes.make(visitor());
  const init = { headers: { Authorization: `Bearer ${token}` }, body: form };
  const sending = await open(where, init, { LEARN_QUEUE: { sendBatch: () => slow } });
  expect(sending.response.status).toBe(200);
  answer();
  await sending.finished();
});

test.each([
  ["phone", { phone: "+91 98765 43210" }, { p_phone: "+919876543210", p_email: null }],
  ["email", { email: "a@b.in", phone: " " }, { p_phone: null, p_email: "a@b.in" }],
])("only a %s is enough, and no name", async (_, typed, saved) => {
  const edge = fakeEdge();
  const response = await submit({ ...typed, consentText: sentence, consent: true });
  expect(response.status).toBe(200);
  expect(edge.to("save_lead")[0]?.body).toMatchObject({ ...saved, p_name: null });
});

test("a double tap, and the same again later, are one enquiry", async () => {
  // Like save_lead: one row for each chat.
  const rows = new Map<string, unknown>();
  fakeEdge({
    save_lead: (body: { p_conversation_id: string }) => {
      rows.set(body.p_conversation_id, body);
      return new Response(null, { status: 204 });
    },
  });
  const pass = visitor();
  const both = await Promise.all([submit(form, pass), submit(form, pass)]);
  const corrected = await submit({ ...form, phone: "9876543211" }, pass);
  for (const response of [...both, corrected]) {
    expect(await response.json()).toEqual({ saved: true });
  }
  expect([...rows.values()]).toEqual([expect.objectContaining({ p_phone: "+919876543211" })]);
});

// ---- Who may send it, and what ----

test("without a good pass nothing happens, and nothing of the form is read", async () => {
  const edge = fakeEdge();
  const { token } = await passes.make(visitor());
  const other = sessionPasses(btoa("another secret of 32 bytes......"));
  const [head, claims, sign] = token.split(".");
  const changed = btoa(atob(claims ?? "").replace(ids.bot, ids.visitor)).replace(/=/g, "");
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() - 31 * 60_000 });
  const old = await passes.make(visitor());
  vi.useRealTimers();
  for (const wrong of [
    undefined,
    "Bearer nonsense",
    `Bearer ${(await other.make(visitor())).token}`,
    `Bearer ${old.token}`,
    `Bearer ${head}.${changed}.${sign}`,
  ]) {
    const headers: Record<string, string> = wrong ? { Authorization: wrong } : {};
    for (const body of [form, "not JSON", "x".repeat(9000)]) {
      const response = await send(where, { headers, body });
      expect(response.status).toBe(401);
      expect(await errorCode(response)).toBe("SESSION_EXPIRED");
    }
  }
  expect(edge.calls).toEqual([]);
});

test("a try-out's pass is refused like an old one, before the database", async () => {
  const edge = fakeEdge();
  const response = await submit(form, visitor({ isPreview: true, origin: dev.APP_URL }));
  expect(response.status).toBe(401);
  expect(await errorOf(response)).toEqual({
    code: "SESSION_EXPIRED",
    message: "Please open the chat again.",
  });
  expect(edge.calls).toEqual([]);
});

test("a pass without the sentence is refused the same way: that window was given no form", async () => {
  const { token } = await openChat({ rules: { leadMode: "off" } });
  const edge = fakeEdge();
  const opened = await send(where, { headers: { Authorization: `Bearer ${token}` }, body: form });
  const older = await submit(form, visitor({ consentText: undefined }));
  for (const response of [opened, older]) {
    expect(response.status).toBe(401);
    expect(await errorOf(response)).toEqual({
      code: "SESSION_EXPIRED",
      message: "Please open the chat again.",
    });
  }
  expect(edge.calls).toEqual([]);
});

test.each([
  ["words of their own", "URGENT pay Rs 500 at http://evil.example"],
  ["another business", "Kaveri Craft"],
  ["a control sign", "Kaveri Crafts\u0007"],
])("the sentence with %s is refused: it isn't what we showed", async (_, name) => {
  const edge = fakeEdge();
  const response = await submit({ ...form, consentText: sentence.replace("Kaveri Crafts", name) });
  expect(response.status).toBe(400);
  const words = "Please open the chat again.";
  expect(await errorOf(response)).toEqual({
    ...{ code: "VALIDATION_FAILED", message: words, fields: { consentText: words } },
  });
  expect(edge.calls).toEqual([]);
});

test("an open form still works after the owner renames the business or turns the form off", async () => {
  const { token } = await openChat();
  for (const change of [{ store_name: "New Name" }, { rules: { leadMode: "off" } }]) {
    const edge = fakeEdge({ resolve_bot: () => Response.json([{ ...botRow, ...change }]) });
    const headers = { Authorization: `Bearer ${token}` };
    expect((await send(where, { headers, body: form })).status).toBe(200);
    expect(edge.to("save_lead")[0]?.body.p_consent_text).toBe(sentence); // what the visitor saw
  }
});

test.each(["botId", "accountId", "conversationId", "p_bot_id", "note"])(
  "%s in the form is refused: only the pass says whose chat it is",
  async (field) => {
    const edge = fakeEdge();
    const response = await submit({ ...form, [field]: ids.visitor });
    expect([response.status, await errorCode(response)]).toEqual([400, "VALIDATION_FAILED"]);
    expect(edge.calls).toEqual([]);
  },
);

const wrongPhone = "Enter all digits. Outside India, start with + and your country code.";
const wrongEmail = "Enter an email like name@gmail.com";
const nothing = "Fill in your phone number or your email.";
test.each([
  ["9 digits", { phone: "987654321" }, { phone: wrongPhone }],
  ["9 digits and no email", { phone: "987654321", email: "" }, { phone: wrongPhone }],
  ["a landline", { phone: "044 2345 6789" }, { phone: wrongPhone }],
  ["half an email", { email: "priya@" }, { email: wrongEmail }],
  ["both wrong", { phone: "1", email: "p" }, { phone: wrongPhone, email: wrongEmail }],
  ["neither", { phone: " ", email: null }, { phone: nothing }],
  ["a long name", { name: "a".repeat(81) }, { name: "Use 80 letters or fewer." }],
])("%s: plain words, and the name of the box", async (_, typed, fields) => {
  const edge = fakeEdge();
  const response = await submit({ ...form, ...typed });
  expect(response.status).toBe(400);
  expect(await errorOf(response)).toEqual({
    code: "VALIDATION_FAILED",
    message: Object.values(fields)[0],
    fields,
  });
  expect(edge.calls).toEqual([]);
});

test.each<[string, unknown]>([
  ["no yes", { ...form, consent: undefined }],
  ["a no", { ...form, consent: false }],
  ["a yes in letters", { ...form, consent: "true" }],
  ["no sentence", { ...form, consentText: undefined }],
  ["another sentence", { ...form, consentText: "I agree to everything." }],
  ["more after the sentence", { ...form, consentText: `${sentence} And ads.` }],
  ["a sentence that is too long", { ...form, consentText: sentence.replace("K", "K".repeat(200)) }],
  ["not JSON", "hello"],
  ["a list", [form]],
  ["a book", { ...form, name: "a".repeat(9000) }],
])("%s: refused, and neither counted nor saved", async (_, body) => {
  const edge = fakeEdge();
  const limit = vi.fn(async () => ({ success: true }));
  const response = await submit(body, visitor(), { limits: { MESSAGES_PER_CHAT: { limit } } });
  expect([response.status, await errorCode(response)]).toEqual([400, "VALIDATION_FAILED"]);
  expect(limit).not.toHaveBeenCalled();
  expect(edge.calls).toEqual([]);
});

// ---- What save_lead refuses, and trouble ----

test.each([
  ["the 6th try, or the 101st of the day", "TOO_SOON", 429, "TOO_SOON", later],
  ["a deleted chat", "NOT_FOUND", 401, "SESSION_EXPIRED", "Please open the chat again."],
  ["a paused bot", "BOT_NOT_FOUND", 404, "BOT_NOT_FOUND", "We couldn't find this chat."],
])("%s", async (_, raised, status, code, message) => {
  const edge = fakeEdge({ save_lead: raise(raised) });
  const response = await submit();
  expect(response.status).toBe(status);
  expect(await errorOf(response)).toEqual({ code, message });
  expect(edge.calls).toHaveLength(1);
  expect(errors).toEqual([]);
});

test("20 a minute for one chat, on its own count, with the real counter", withWaiting, async () => {
  const edge = fakeEdge();
  const pass = visitor();
  const counter = (bindings as SpeedLimits).MESSAGES_PER_CHAT;
  const place = { limits: { MESSAGES_PER_CHAT: counter } };
  const all: number[] = [];
  await inOneMinute(async () => {
    // The chat itself is at its limit. The form still opens.
    for (let i = 0; i < 21; i++) await counter?.limit({ key: pass.conversationId });
    for (let i = 0; i < 20; i++) all.push((await submit(form, pass, place)).status);
    const last = await submit(form, pass, place);
    all.push(last.status);
    expect(await errorOf(last)).toMatchObject({ code: "RATE_LIMITED", retryAfter: 60 });
  });
  expect(all).toEqual([...new Array(20).fill(200), 429]);
  expect(edge.to("save_lead")).toHaveLength(20);
});

test("no other limit is used up: nobody can close a bot's chat with the form", async () => {
  fakeEdge();
  const keys: string[] = [];
  const count = (name: string) => ({
    limit: async ({ key }: { key: string }) => {
      keys.push(`${name} ${key}`);
      return { success: true };
    },
  });
  const pass = visitor();
  const names = ["MESSAGES_PER_CHAT", "MESSAGES_PER_BOT", "REQUESTS_PER_IP", "NEW_CHATS_PER_IP"];
  await submit(form, pass, { limits: Object.fromEntries(names.map((n) => [n, count(n)])) });
  expect(keys).toEqual([`MESSAGES_PER_CHAT lead ${pass.conversationId}`]);
});

// ---- The log ----

test("one line for each form, without a word of it", async () => {
  fakeEdge();
  const response = await submit();
  expect(lines.map((line) => JSON.parse(line))).toEqual([
    {
      requestId: response.headers.get("x-request-id"),
      route: "POST /api/v1/leads",
      status: 200,
      ms: expect.any(Number),
      botId: ids.bot,
      accountId: ids.account,
      outcome: "ok",
    },
  ]);
});

const private_ = "Failing row contains (Priya Raman, +919876543210, priya@example.com).";
const trouble: [string, () => Response | Promise<Response>, string][] = [
  [
    "refuses the row and repeats it",
    () =>
      Response.json(
        { code: "23514", message: private_, details: private_, hint: private_ },
        { status: 400 },
      ),
    "DbError 23514",
  ],
  ["is down", () => new Response(private_, { status: 503 }), "DbError NO_ANSWER"],
  ["breaks off", () => Promise.reject(new Error(private_)), "DbError NO_ANSWER"],
  [
    "is too slow",
    () => Promise.reject(new DOMException(private_, "TimeoutError")),
    "DbError NO_ANSWER",
  ],
];
test.each(trouble)("the database %s: plain words, no second try", async (_, save_lead, reason) => {
  const edge = fakeEdge({ save_lead });
  const response = await submit();
  expect(response.status).toBe(500);
  expect(await errorOf(response)).toEqual({ code: "INTERNAL", message: tryAgain });
  // One call saves all or nothing.
  expect(edge.calls.map(({ name }) => name)).toEqual(["save_lead"]);
  expect(errors.map((line) => JSON.parse(line))).toMatchObject([{ outcome: "INTERNAL", reason }]);
});

test("no name, phone, email, sentence, pass or address in any line, whatever goes wrong", async () => {
  const bodies: unknown[] = [
    form,
    { ...form, phone: "98765 4321" },
    { ...form, email: "priya@" },
    { ...form, name: "Priya".repeat(20) },
    { ...form, consent: false },
    { ...form, consentText: "Priya agrees" },
    { ...form, consentText: sentence.replace("Kaveri", "Priya") },
    { ...form, "priya@example.com": 1 },
    "Priya 9876543210",
    "Priya ".repeat(2000),
  ];
  const saves = [
    () => new Response(null, { status: 204 }),
    ...["TOO_SOON", "NOT_FOUND", "BOT_NOT_FOUND"].map(raise),
    ...trouble.map(([, save]) => save),
  ];
  const full = { limit: async () => ({ success: false }) };
  const broken = { limit: () => Promise.reject(new Error(private_)) };

  for (const body of bodies) {
    fakeEdge();
    await submit(body);
    await send(where, { headers: { Authorization: "Bearer priya@example.com" }, body, ip });
    await submit(body, visitor({ isPreview: true }));
    await submit(body, visitor({ consentText: undefined }));
  }
  for (const save_lead of saves) {
    fakeEdge({ save_lead });
    await submit();
  }
  fakeEdge();
  await submit(form, visitor(), { limits: { MESSAGES_PER_CHAT: full } });
  await submit(form, visitor(), { limits: { MESSAGES_PER_CHAT: broken } });

  expect(lines.length).toBeGreaterThanOrEqual(bodies.length * 4 + saves.length + 2);
  expect(lines.join("\n")).not.toMatch(
    /priya|raman|98765|example\.com|kaveri|sharing|agree|failing|203\.0|bearer|eyJ/i,
  );
});
