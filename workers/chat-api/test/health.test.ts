import { exports } from "cloudflare:workers";
import { expect, test } from "vitest";

test("health says ok and which version is live", async () => {
  const response = await exports.default.fetch("https://chat.test/api/v1/health");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true, version: "local" });
});

test("an unknown address is not found", async () => {
  const response = await exports.default.fetch("https://chat.test/nope");
  expect(response.status).toBe(404);
});
