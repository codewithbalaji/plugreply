import { learnMessage } from "@plugreply/shared/schemas/learning";
import { afterEach, expect, test, vi } from "vitest";
import learnConfig from "../../learn/wrangler.jsonc?raw";
import { env as local } from "../src/env";
import config from "../wrangler.jsonc?raw";
import {
  botRow,
  dev,
  errorCode,
  fakeEdge,
  ids,
  inOneMinute,
  newKey,
  open,
  send,
  withWaiting,
} from "./fakes";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const ask = (key: string, Origin?: string, options = {}) =>
  send(`/api/v1/config/${key}`, { headers: Origin ? { Origin } : {} }, options);

test("one of the owner's websites gets the bot's look, for a minute", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const edge = fakeEdge();
  const key = newKey();
  const response = await ask(key, "https://yourshop.in");
  expect(response.status).toBe(200);
  expect(response.headers.get("access-control-allow-origin")).toBe("https://yourshop.in");
  expect(response.headers.get("vary")).toBe("Origin");
  expect(response.headers.get("cache-control")).toBe("public, max-age=60");
  expect(await response.json()).toEqual({
    publicKey: key,
    name: "Asha",
    storeName: "Kaveri Crafts",
    language: "en",
    look: {
      color: "#112233",
      position: "right",
      logoUrl: null,
      buttonText: null,
      theme: "auto",
      design: "classic",
    },
    welcome: "Vanakkam!",
    suggestedQuestions: ["What do you offer?", "What are your prices?", "How can I contact you?"],
    showPoweredBy: true,
    turnstileSiteKey: "0xSITEKEY",
    status: "ready",
  });
  expect(edge.to("resolve_bot")[0]?.body).toEqual({ p_public_key: key });
});

test("the owner's choice of design, light or dark reaches the website", async () => {
  fakeEdge({
    resolve_bot: () =>
      Response.json([{ ...botRow, look: { ...botRow.look, theme: "dark", design: "bold" } }]),
  });
  const response = await ask(newKey(), "https://yourshop.in");
  expect(await response.json()).toMatchObject({
    look: { color: "#112233", theme: "dark", design: "bold" },
  });
});

test("everybody can read it, so it has no phone number and no email", async () => {
  fakeEdge();
  const text = await (await ask(newKey(), "https://yourshop.in")).text();
  expect(text).not.toMatch(/9876543210|owner@/);
});

test("the plan's languages decide between English and the visitor's language", async () => {
  fakeEdge({ resolve_bot: () => Response.json([{ ...botRow, languages: ["en", "hi", "ta"] }]) });
  const response = await ask(newKey(), "https://yourshop.in");
  expect(await response.json()).toMatchObject({ language: "auto" });
});

test("the second page view asks nobody, and the button is noted once", async () => {
  const edge = fakeEdge();
  const key = newKey();
  const first = await ask(key, "https://www.yourshop.in");
  const second = await ask(key, "https://www.yourshop.in");
  expect(await second.json()).toEqual(await first.json());
  expect(second.headers.get("access-control-allow-origin")).toBe("https://www.yourshop.in");
  expect(second.headers.get("x-request-id")).not.toBe(first.headers.get("x-request-id"));
  expect(edge.to("resolve_bot")).toHaveLength(1);
  expect(edge.to("mark_bot_seen").map((call) => call.body)).toEqual([{ p_bot_id: botRow.bot_id }]);

  // Another website of the owner has its own saved answer, with its own name in it.
  const blog = await ask(key, "https://blog.yourshop.in");
  expect(blog.headers.get("access-control-allow-origin")).toBe("https://blog.yourshop.in");
});

const waiting = ["55555555-5555-4555-8555-555555555555", "66666666-6666-4666-8666-666666666666"];
const emailsWait = { mark_bot_seen: () => Response.json(waiting) };

test("the emails that wait go into the learning queue, by number only", async () => {
  const sendBatch = vi.fn(async (_messages: unknown) => {});
  fakeEdge(emailsWait);
  await ask(newKey(), "https://yourshop.in", { LEARN_QUEUE: { sendBatch } });
  const messages = waiting.map((alertId) => ({ body: { type: "alert", alertId } }));
  expect(sendBatch.mock.calls).toEqual([[messages]]);
  for (const { body } of messages) expect(learnMessage.parse(body)).toEqual(body);

  fakeEdge();
  await ask(newKey(), "https://yourshop.in", { LEARN_QUEUE: { sendBatch } });
  expect(sendBatch).toHaveBeenCalledOnce(); // nothing waits: no message
});

test("a queue that fails, never answers or isn't there costs the visitor nothing", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const full = async () => {
    throw new Error("priya@example.com");
  };
  for (const LEARN_QUEUE of [{ sendBatch: full }, undefined]) {
    fakeEdge(emailsWait);
    const response = await ask(newKey(), "https://yourshop.in", { LEARN_QUEUE });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ name: "Asha" });
    expect(String(log.mock.lastCall)).toContain('"work":"mark_bot_seen"');
  }
  expect(String(log.mock.calls)).not.toContain("priya");

  fakeEdge(emailsWait);
  let answer = () => {};
  const slow = new Promise<void>((resolve) => {
    answer = resolve;
  });
  const LEARN_QUEUE = { sendBatch: () => slow };
  const headers = { Origin: "https://yourshop.in" };
  const visit = await open(`/api/v1/config/${newKey()}`, { headers }, { LEARN_QUEUE });
  expect(visit.response.status).toBe(200); // the queue hasn't answered yet
  answer();
  await visit.finished();
});

test("a try-out in our dashboard never makes a bot live", async () => {
  const sendBatch = vi.fn(async () => {});
  // Even when somebody writes our own address in the list of websites.
  const allowed_domains = ["app.example", "yourshop.in"];
  const edge = fakeEdge({
    ...emailsWait,
    resolve_bot: () => Response.json([{ ...botRow, allowed_domains }]),
  });
  const key = newKey();
  const place = { LEARN_QUEUE: { sendBatch } };
  expect((await ask(key, dev.APP_URL, place)).status).toBe(200);
  await send(`/w/${key}?preview=1`, {}, place);
  const body = {
    ...{ publicKey: key, visitorId: ids.visitor, pageUrl: "https://app.example/app/bot/try" },
    ...{ origin: dev.APP_URL, preview: true },
  };
  const headers = { Authorization: "Bearer owner" };
  const session = await send("/api/v1/session", { headers, body }, place);
  expect(session.status).toBe(200);
  expect(edge.to("mark_bot_seen")).toHaveLength(0);
  expect(sendBatch).not.toHaveBeenCalled();
});

test("this Worker puts emails in the queue that the learning worker reads", () => {
  const queues = [...config.matchAll(/"binding": "LEARN_QUEUE", "queue": "([\w-]+)"/g)].map(
    (m) => m[1],
  );
  expect(queues).toEqual(["learn-pages", "learn-pages-dev", "learn-pages"]);
  for (const queue of queues)
    expect(learnConfig).toMatch(new RegExp(`"consumers": \\[[^\\]]*"queue": "${queue}"`));
});

test.each([
  "https://yourshop.in.evil.com",
  "https://evil.com",
  "https://evilyourshop.in",
  "https://shop.yourshop.in",
  "https://yourshop.in:8443",
  "https://yourshop.in@evil.com",
  "http://yourshop.in",
  "http://localhost:3000",
  "http://127.0.0.1",
  "https://app.example",
  "null",
  undefined,
])("%s isn't the owner's website and gets nothing", async (origin) => {
  const edge = fakeEdge();
  const response = await ask(newKey(), origin);
  expect(response.status).toBe(403);
  expect(response.headers.get("access-control-allow-origin")).toBeNull();
  expect(await errorCode(response)).toBe("DOMAIN_NOT_ALLOWED");
  expect(edge.to("mark_bot_seen")).toHaveLength(0);
});

test("a refusal is saved with us, never in the browser, so a new website waits a minute at most", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const edge = fakeEdge();
  const key = newKey();
  for (let i = 0; i < 2; i++) {
    const response = await ask(key, "https://new.example");
    expect(response.status).toBe(403);
    expect(response.headers.get("cache-control")).toBe("no-store");
  }
  expect(edge.to("resolve_bot")).toHaveLength(1);

  vi.setSystemTime(Date.now() + 60_000);
  fakeEdge({ resolve_bot: () => Response.json([{ ...botRow, allowed_domains: ["new.example"] }]) });
  expect((await ask(key, "https://new.example")).status).toBe(200);
});

test("a change in the look is there after a minute, the visitor's browser included", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const key = newKey();
  fakeEdge();
  await ask(key, "https://yourshop.in");
  vi.setSystemTime(Date.now() + 45_000);
  const edge = fakeEdge({ resolve_bot: () => Response.json([{ ...botRow, name: "Meena" }]) });
  const saved = await ask(key, "https://yourshop.in");
  expect(saved.headers.get("cache-control")).toBe("public, max-age=15");
  expect(await saved.json()).toMatchObject({ name: "Asha" });
  expect(edge.calls).toHaveLength(0);

  vi.setSystemTime(Date.now() + 15_000);
  const changed = await ask(key, "https://yourshop.in");
  expect(changed.headers.get("cache-control")).toBe("public, max-age=60");
  expect(await changed.json()).toMatchObject({ name: "Meena" });
});

test("the old and the new address of the chat both answer, and each saves its answer for itself", async () => {
  const [key, headers] = [newKey(), { Origin: "https://yourshop.in" }];
  const edge = fakeEdge();
  for (const host of ["chat.example", "chat.new.example", "chat.example", "chat.new.example"]) {
    const response = await send(`/api/v1/config/${key}`, { headers, host });
    expect(await response.json()).toMatchObject({ name: "Asha" });
  }
  expect(edge.to("resolve_bot")).toHaveLength(2);
});

test("a saved answer that can't be read counts as none", async () => {
  const match = vi.spyOn(caches.default, "match");
  for (const broken of [
    () => Promise.reject(new Error("cache down")),
    async () => new Response("<h1>"),
    async () => Response.json(null),
    async () => Response.json({}),
  ]) {
    match.mockImplementation(broken);
    fakeEdge();
    expect((await ask(newKey(), "https://yourshop.in")).status).toBe(200);
    vi.spyOn(console, "error").mockImplementation(() => {});
    fakeEdge({ resolve_bot: () => Promise.reject(new Error("down")) });
    expect(await (await ask(newKey(), "https://yourshop.in")).text()).toContain("Chat is busy");
  }
});

test("localhost shows the button on a computer and in CI", async () => {
  fakeEdge();
  for (const origin of ["http://localhost:3000", "http://127.0.0.1:8799"]) {
    expect((await ask(newKey(), origin, { settings: local })).status).toBe(200);
  }
  const other = await ask(newKey(), "http://localhost.evil.com", { settings: local });
  expect(other.status).toBe(403);
});

test("an unknown or paused bot is not found, and a false key never reaches the database", async () => {
  const edge = fakeEdge({ resolve_bot: () => Response.json([]) });
  const unknown = await ask(newKey(), "https://yourshop.in");
  expect(unknown.status).toBe(404);
  expect(await errorCode(unknown)).toBe("BOT_NOT_FOUND");
  expect((await ask("pk_nope", "https://yourshop.in")).status).toBe(404);
  expect(edge.to("resolve_bot")).toHaveLength(1);
});

test("noting the button is never in the visitor's way", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  fakeEdge({
    mark_bot_seen: () => Response.json({ code: "57014", message: "slow" }, { status: 500 }),
  });
  expect((await ask(newKey(), "https://yourshop.in")).status).toBe(200);
});

test("when the database is down nothing is saved, and its words stay here", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const key = newKey();
  fakeEdge({ resolve_bot: () => new Response("<h1>upstream secret</h1>", { status: 502 }) });
  const down = await ask(key, "https://yourshop.in");
  expect(down.status).toBe(500);
  expect(down.headers.get("cache-control")).toBe("no-store");
  expect(await down.json()).toEqual({
    error: { code: "INTERNAL", message: "Chat is busy, please try again in a minute." },
  });
  fakeEdge();
  expect((await ask(key, "https://yourshop.in")).status).toBe(200);
});

test(
  "a look asks the database 60 times a minute for one internet address, also for a whole IPv6 half",
  withWaiting,
  async () => {
    fakeEdge();
    const half = `2401:4900:${Math.floor(Math.random() * 65536).toString(16)}:12`;
    const headers = { Origin: "https://yourshop.in" };
    const statuses: number[] = [];
    await inOneMinute(async () => {
      for (let i = 1; i <= 61; i++) {
        const ip = `${half}::${i.toString(16)}`;
        statuses.push((await send(`/api/v1/config/${newKey()}`, { headers, ip })).status);
      }
    });
    expect(statuses).toEqual([...Array(60).fill(200), 429]);

    // It closes nothing else for the neighbours behind the same address.
    expect((await send(`/w/${newKey()}`, { ip: `${half}::1` })).status).toBe(200);
  },
);

test("the button stays when we may not or can't ask the database", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const key = newKey();
  const origin = "https://yourshop.in";
  fakeEdge();
  await ask(key, origin);
  const never = { REQUESTS_PER_IP: { limit: async () => ({ success: false }) } };
  expect((await ask(key, origin, { limits: never })).status).toBe(200); // a saved one isn't counted

  vi.setSystemTime(Date.now() + 10 * 60_000);
  const edge = fakeEdge();
  const limited = await ask(key, origin, { limits: never });
  expect(limited.status).toBe(200);
  expect(limited.headers.get("cache-control")).toBe("public, max-age=0");
  expect(await limited.json()).toMatchObject({ name: "Asha" });
  expect(edge.calls).toHaveLength(0);

  fakeEdge({ resolve_bot: () => new Response("", { status: 503 }) });
  expect((await ask(key, origin)).status).toBe(200);

  // But when the database says no, it is no.
  fakeEdge({ resolve_bot: () => Response.json([]) });
  expect((await ask(key, origin)).status).toBe(404);
});
