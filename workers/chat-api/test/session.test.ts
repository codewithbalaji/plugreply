import { afterEach, expect, test, vi } from "vitest";
import { env as local } from "../src/env";
import { sessionPasses } from "../src/session-pass";
import {
  dev,
  errorCode,
  fakeEdge,
  ids,
  inOneMinute,
  newIp,
  newKey,
  send,
  withWaiting,
} from "./fakes";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const visit = {
  publicKey: newKey(),
  origin: "https://yourshop.in",
  pageUrl: "https://yourshop.in/sarees?email=priya@example.com#top",
  visitorId: ids.visitor,
  turnstileToken: "human",
};
const { turnstileToken: _, ...noToken } = visit;
const tryOut = { ...noToken, origin: "https://app.example", preview: true };
const start = (body: unknown, headers = {}, more = {}) =>
  send("/api/v1/session", { body, headers }, more);

test("a visitor gets a pass for this bot and this chat, for 30 minutes", async () => {
  const edge = fakeEdge();
  const ip = newIp();
  const response = await send("/api/v1/session", { body: visit, ip });
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("access-control-allow-origin")).toBeNull();
  const { token, expiresAt, ...rest } = await response.json<{ token: string; expiresAt: string }>();
  expect(rest).toEqual({
    conversationId: ids.chat,
    history: [],
    leadForm: {
      when: "when_stuck",
      consentText: "By sharing, you agree that Kaveri Crafts may contact you about your question.",
    },
  });

  const claims = JSON.parse(atob(token.split(".")[1] ?? ""));
  expect(claims).toEqual({
    bid: ids.bot,
    aid: ids.account,
    cid: ids.chat,
    vid: ids.visitor,
    org: "https://yourshop.in",
    prv: false,
    con: "By sharing, you agree that Kaveri Crafts may contact you about your question.",
    exp: Date.parse(expiresAt) / 1000,
  });
  expect(Math.abs(Date.parse(expiresAt) - Date.now() - 30 * 60_000)).toBeLessThan(5000);
  expect((await sessionPasses(dev.SESSION_SIGNING_KEY).read(`Bearer ${token}`)).botId).toBe(
    ids.bot,
  );

  // The human check: our secret, the visitor's address, and a number so that asking again is the same question.
  expect(edge.to("siteverify")[0]?.body).toEqual({
    secret: "made-up-human-key-key",
    response: "human",
    remoteip: ip,
    idempotency_key: expect.stringMatching(/^[0-9a-f-]{36}$/),
  });
  // The page's address is saved without what comes after the question mark.
  expect(edge.to("start_conversation")[0]?.body).toEqual({
    p_account_id: ids.account,
    p_bot_id: ids.bot,
    p_visitor_id: ids.visitor,
    p_page_url: "https://yourshop.in/sarees",
    p_is_preview: false,
  });
});

test("an old chat goes on only when the database says it is this visitor's", async () => {
  const theirs = "55555555-5555-4555-8555-555555555555";
  const history = [
    { id: "1", role: "visitor", text: "Hi", sources: [], createdAt: "2026-12-23T09:00:00Z" },
  ];
  // Like start_conversation: somebody else's chat gives a new one.
  const edge = fakeEdge({
    start_conversation: (body: { p_conversation_id: string }) =>
      Response.json([
        body.p_conversation_id === ids.chat
          ? { conversation_id: ids.chat, history }
          : { conversation_id: "66666666-6666-4666-8666-666666666666", history: [] },
      ]),
  });
  const mine = await start({ ...visit, conversationId: ids.chat });
  expect(await mine.json()).toMatchObject({ conversationId: ids.chat, history });

  const other = await start({ ...visit, conversationId: theirs });
  const { token, ...rest } = await other.json<{ token: string }>();
  expect(rest).toMatchObject({
    conversationId: "66666666-6666-4666-8666-666666666666",
    history: [],
  });
  const pass = await sessionPasses(dev.SESSION_SIGNING_KEY).read(`Bearer ${token}`);
  expect(pass.conversationId).not.toBe(theirs);
  expect(edge.to("start_conversation")[1]?.body).toMatchObject({
    p_conversation_id: theirs,
    p_visitor_id: ids.visitor,
    p_bot_id: ids.bot,
  });
});

test("old answers that weren't one come with their buttons", async () => {
  const at = "2026-12-23T09:00:00Z";
  const row = (id: string, outcome: string | null) => ({
    ...{ id, role: outcome ? "bot" : "visitor", text: "x", sources: [], createdAt: at, outcome },
  });
  const history = [row("1", null), row("2", "answered"), row("3", null), row("4", "not_found")];
  fakeEdge({
    start_conversation: () => Response.json([{ conversation_id: ids.chat, history }]),
  });
  const { history: seen } = await (await start(visit)).json<{ history: unknown[] }>();
  const message = { role: "bot", text: "x", sources: [], createdAt: at };
  const contact = { whatsapp: "https://wa.me/919876543210", email: "mailto:owner@yourshop.in" };
  expect(seen).toEqual([
    { ...message, id: "1", role: "visitor" },
    { ...message, id: "2" },
    { ...message, id: "3", role: "visitor" },
    { ...message, id: "4", contact },
  ]);
});

test("an unknown or paused bot has no chat", async () => {
  const edge = fakeEdge({ resolve_bot: () => Response.json([]) });
  const response = await start(visit);
  expect(response.status).toBe(404);
  expect(await errorCode(response)).toBe("BOT_NOT_FOUND");
  expect(edge.to("start_conversation")).toHaveLength(0);
});

test.each([
  "https://yourshop.in.evil.com",
  "http://yourshop.in",
  "http://localhost:3000",
  "https://app.example",
])("no chat on %s", async (origin) => {
  const edge = fakeEdge();
  const response = await start({ ...visit, origin });
  expect(response.status).toBe(403);
  expect(await errorCode(response)).toBe("DOMAIN_NOT_ALLOWED");
  expect(edge.to("start_conversation")).toHaveLength(0);
});

test.each([
  ["refused", () => Response.json({ success: false, "error-codes": ["timeout-or-duplicate"] })],
  ["made for another address", () => Response.json({ success: true, hostname: "evil.com" })],
  ["not JSON", () => new Response("oops")],
  ["not answered", () => Promise.reject(new Error("down"))],
  ["in trouble twice", () => Response.json({ success: false, "error-codes": ["internal-error"] })],
])("no chat when the human check is %s", async (_name, siteverify) => {
  const edge = fakeEdge({ siteverify });
  const response = await start(visit);
  expect(response.status).toBe(403);
  expect(await errorCode(response)).toBe("TURNSTILE_FAILED");
  expect(edge.to("start_conversation")).toHaveLength(0);
});

test.each([
  ["didn't answer", () => new Response("", { status: 503 })],
  ["had trouble", () => Response.json({ success: false, "error-codes": ["internal-error"] })],
])(
  "the human check is asked again when Cloudflare %s, with the same number",
  async (_name, trouble) => {
    let first = true;
    const edge = fakeEdge({
      siteverify: () => {
        if (!first) return Response.json({ success: true, hostname: "chat.example" });
        first = false;
        return trouble();
      },
    });
    expect((await start(visit)).status).toBe(200);
    const [one, two] = edge.to("siteverify");
    expect(two?.body.idempotency_key).toBe(one?.body.idempotency_key);
  },
);

test("the human check counts at the address of ours that the visitor is on, and at no other", async () => {
  const hosts = ["chat.example", "chat.new.example"];
  for (const host of hosts) {
    for (const hostname of [...hosts, "evil.com", `${host}.evil.com`, `www.${host}`, undefined]) {
      const edge = fakeEdge({ siteverify: () => Response.json({ success: true, hostname }) });
      const response = await send("/api/v1/session", { body: visit, host });
      expect(response.status).toBe(hostname === host ? 200 : 403);
      expect(edge.to("start_conversation")).toHaveLength(hostname === host ? 1 : 0);
    }
  }
});

test("Cloudflare's test keys, which name another address, work only on a computer", async () => {
  fakeEdge({ siteverify: () => Response.json({ success: true, hostname: "example.com" }) });
  expect((await start(visit)).status).toBe(403);
  expect((await start(visit, {}, { settings: local })).status).toBe(200);
});

test("a try-out needs the owner's sign-in in place of the human check, and is marked", async () => {
  const edge = fakeEdge();
  const response = await start(tryOut, { Authorization: "Bearer owners-token" });
  expect(response.status).toBe(200);
  const { token } = await response.json<{ token: string }>();
  const pass = await sessionPasses(dev.SESSION_SIGNING_KEY).read(`Bearer ${token}`);
  expect(pass).toMatchObject({ isPreview: true, origin: "https://app.example" });
  expect(edge.to("start_conversation")[0]?.body.p_is_preview).toBe(true);
  expect(edge.to("siteverify")).toHaveLength(0);
  // Both questions are asked as the owner, not with our own key.
  for (const name of ["user", "my_account_id"]) {
    expect(edge.to(name)[0]?.headers.get("authorization")).toBe("Bearer owners-token");
  }
});

const signedIn = { Authorization: "Bearer a-token" };
test.each([
  ["without a sign-in", tryOut, {}, {}, 401, "UNAUTHORIZED"],
  [
    "signed out",
    tryOut,
    signedIn,
    { user: () => Response.json({}, { status: 403 }) },
    401,
    "UNAUTHORIZED",
  ],
  [
    "with a false token",
    tryOut,
    signedIn,
    { my_account_id: () => Response.json({}, { status: 401 }) },
    401,
    "UNAUTHORIZED",
  ],
  [
    "with a key that is no owner",
    tryOut,
    signedIn,
    { my_account_id: () => Response.json(null) },
    401,
    "UNAUTHORIZED",
  ],
  [
    "of somebody else's bot",
    tryOut,
    signedIn,
    { my_account_id: () => Response.json(ids.visitor) },
    403,
    "FORBIDDEN",
  ],
  [
    "outside our dashboard",
    { ...tryOut, origin: "https://yourshop.in" },
    signedIn,
    {},
    403,
    "DOMAIN_NOT_ALLOWED",
  ],
])("no try-out %s", async (_name, body, headers, changes, status, code) => {
  const edge = fakeEdge(changes);
  const response = await start(body, headers);
  expect(response.status).toBe(status);
  expect(await errorCode(response)).toBe(code);
  expect(edge.to("start_conversation")).toHaveLength(0);
});

const busy = {
  error: { code: "INTERNAL", message: "Chat is busy, please try again in a minute." },
};
test.each(["user", "my_account_id"])(
  "Supabase's trouble with %s doesn't mean signed out",
  async (name) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const trouble of [
      () => new Response("", { status: 500 }),
      () => new Response("", { status: 429 }),
      () => Promise.reject(new DOMException("slow", "TimeoutError")),
      () => Promise.reject(new TypeError("network")),
    ]) {
      const edge = fakeEdge({ [name]: trouble });
      const response = await start(tryOut, signedIn);
      expect(response.status).toBe(500);
      expect(await response.json()).toEqual(busy);
      expect(edge.to("start_conversation")).toHaveLength(0);
    }
  },
);

test("when the database is down the visitor can try again", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  fakeEdge({ start_conversation: () => new Response("", { status: 503 }) });
  expect(await (await start(visit)).json()).toEqual(busy);
});

test("nobody waits for ever: each question to others has its time", async () => {
  const times = new Map<AbortSignal, number>();
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
    const signal = timeout(ms);
    times.set(signal, ms);
    return signal;
  });
  const edge = fakeEdge();
  await start(visit);
  await start(tryOut, signedIn);
  const waits = edge.calls.map(({ name, signal }) => [name, signal && times.get(signal)]);
  expect(Object.fromEntries(waits)).toEqual({
    resolve_bot: 10_000,
    siteverify: 5000,
    start_conversation: 10_000,
    user: 10_000,
    my_account_id: 10_000,
  });
});

test("our database key goes only where Supabase wants it", async () => {
  const edge = fakeEdge();
  await start(visit);
  for (const name of ["resolve_bot", "start_conversation"]) {
    const headers = edge.to(name)[0]?.headers;
    expect(headers?.get("apikey")).toBe("made-up-database-key");
    expect(headers?.get("authorization")).toBeNull();
  }
});

test("requests that are too long count too", withWaiting, async () => {
  fakeEdge();
  const ip = newIp();
  const statuses: number[] = [];
  await inOneMinute(async () => {
    for (let i = 0; i < 31; i++) {
      statuses.push((await send("/api/v1/session", { body: "x".repeat(40_000), ip })).status);
    }
  });
  expect(statuses).toEqual([...Array(30).fill(400), 429]);
});

test.each([
  ["not JSON", "{"],
  ["with a field we don't know", { ...visit, botId: ids.bot }],
  ["without the human check", noToken],
  ["with a false key", { ...visit, publicKey: "pk_1" }],
  ["far too long", { ...visit, pageUrl: `https://yourshop.in/?${"a".repeat(40_000)}` }],
])("a request %s is refused before anything else", async (_name, body) => {
  const edge = fakeEdge();
  const response = await start(body);
  expect(response.status).toBe(400);
  expect(await errorCode(response)).toBe("VALIDATION_FAILED");
  expect(edge.calls).toHaveLength(0);
});

test(
  "one internet address starts 30 chats a minute, and a phone can't change its half of an IPv6 one",
  withWaiting,
  async () => {
    fakeEdge();
    const half = `2401:4900:${Math.floor(Math.random() * 65536).toString(16)}:12`;
    const statuses: number[] = [];
    await inOneMinute(async () => {
      for (let i = 1; i <= 31; i++) {
        const response = await send("/api/v1/session", {
          body: visit,
          ip: `${half}::${i.toString(16)}`,
        });
        statuses.push(response.status);
        if (i === 31) {
          expect(await response.json()).toMatchObject({
            error: { code: "RATE_LIMITED", retryAfter: 60 },
          });
        }
      }
    });
    expect(statuses).toEqual([...Array(30).fill(200), 429]);
  },
);
