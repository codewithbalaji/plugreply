import { exports } from "cloudflare:workers";
import { afterEach, expect, test, vi } from "vitest";
import { dev, errorCode, fakeEdge, send } from "./fakes";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("health says ok and which version is live", async () => {
  const response = await exports.default.fetch("https://chat.test/api/v1/health");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true, version: "local" });
  expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  expect(response.headers.get("strict-transport-security")).toBe("max-age=31536000");

  // As UptimeRobot asks.
  const head = await exports.default.fetch("https://chat.test/api/v1/health", { method: "HEAD" });
  expect(head.status).toBe(200);
});

test("an unknown address is not found", async () => {
  const response = await exports.default.fetch("https://chat.test/nope");
  expect(response.status).toBe(404);
});

const path = "/api/v1/health?deep=1";
/** A version of its own for every test, because an answer counts for a minute. */
const newVersion = () => ({ settings: { ...dev, VERSION: crypto.randomUUID() } });

test("the simple question never asks the database", async () => {
  const edge = fakeEdge();
  await send("/api/v1/health");
  await send("/api/v1/health?deep=0");
  expect(edge.calls).toHaveLength(0);
});

test("the deep one asks the database, once a minute for everybody", async () => {
  const edge = fakeEdge({ resolve_bot: () => Response.json([]) });
  const place = newVersion();
  for (let i = 0; i < 3; i++) {
    const response = await send(path, {}, place);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, version: place.settings.VERSION });
    expect(response.headers.get("cache-control")).toBe("no-store");
  }
  expect(edge.to("resolve_bot").map(({ body }) => body)).toEqual([{ p_public_key: "health" }]);
});

test("a database that is down gives 503, also from the saved answer, and nobody learns why", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const down = () =>
    Response.json({ code: "57P03", message: "secret words of the database" }, { status: 503 });
  const edge = fakeEdge({ resolve_bot: down });
  const place = newVersion();
  for (let i = 0; i < 2; i++) {
    const response = await send(path, {}, place);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false, version: place.settings.VERSION });
  }
  expect(edge.to("resolve_bot")).toHaveLength(1);
  expect(String(log.mock.calls[0])).toContain('"reason":"57P03"');
  expect(String(log.mock.calls)).not.toContain("secret words");
});

test("somebody who asks too often is stopped before the database", async () => {
  const edge = fakeEdge();
  const limits = { REQUESTS_PER_IP: { limit: async () => ({ success: false }) } };
  const response = await send(path, {}, { ...newVersion(), limits });
  expect(response.status).toBe(429);
  expect(await errorCode(response)).toBe("RATE_LIMITED");
  expect(edge.calls).toHaveLength(0);
});
