import { afterEach, expect, test, vi } from "vitest";
import { env as local } from "../src/env";
import { botRow, errorCode, fakeEdge, newIp, newKey, send } from "./fakes";

afterEach(() => void vi.unstubAllGlobals());

const ask = (key: string, Origin?: string, options = {}) =>
  send(`/api/v1/config/${key}`, { headers: Origin ? { Origin } : {} }, options);

test("one of the owner's websites gets the bot's look, for a minute", async () => {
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
    look: { color: "#112233", position: "right", logoUrl: null, buttonText: null },
    welcome: "Vanakkam!",
    suggestedQuestions: ["What do you offer?", "What are your prices?", "How can I contact you?"],
    showPoweredBy: true,
    turnstileSiteKey: "0xSITEKEY",
    status: "ready",
  });
  expect(edge.to("resolve_bot")[0]?.body).toEqual({ p_public_key: key });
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
  const edge = fakeEdge();
  const key = newKey();
  for (let i = 0; i < 2; i++) {
    const response = await ask(key, "https://new.example");
    expect(response.status).toBe(403);
    expect(response.headers.get("cache-control")).toBe("no-store");
  }
  expect(edge.to("resolve_bot")).toHaveLength(1);
  const place = `https://chat.example/api/v1/config/${key}?origin=https%3A%2F%2Fnew.example`;
  const saved = await caches.default.match(place);
  expect(saved?.headers.get("cache-control")).toBe("max-age=60");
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
  expect(await down.text()).not.toMatch(/upstream|resolve_bot/);
  fakeEdge();
  expect((await ask(key, "https://yourshop.in")).status).toBe(200);
});

test("one internet address gets 60 a minute from the database", async () => {
  fakeEdge();
  const ip = newIp();
  const statuses = [];
  for (let i = 0; i < 61; i++) {
    const headers = { Origin: "https://yourshop.in" };
    statuses.push((await send(`/api/v1/config/${newKey()}`, { headers, ip })).status);
  }
  expect(statuses.slice(0, 60)).toEqual(Array(60).fill(200));
  expect(statuses[60]).toBe(429);
});
