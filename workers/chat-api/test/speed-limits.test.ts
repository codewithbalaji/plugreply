import { limits } from "@bellreply/shared/limits";
import { expect, test, vi } from "vitest";
import { checkSpeed, ipKey } from "../src/speed-limits";
import config from "../wrangler.jsonc?raw";

test("wrangler.jsonc has the numbers of limits.ts, on a computer, dev and production", () => {
  const found = [
    ...config.matchAll(/"name": "(\w+)",\s*"namespace_id": "(\d+)",\s*"simple": (\{.*?\})/g),
  ];
  const wanted = {
    REQUESTS_PER_IP: limits.requestsPerIp,
    WINDOWS_PER_IP: limits.windowsPerIp,
    NEW_CHATS_PER_IP: limits.newChatsPerIp,
    MESSAGES_PER_CHAT: limits.messagesPerChat,
    MESSAGES_PER_BOT: limits.messagesPerBot,
  };
  const numbers = found.map(([, name, , simple]) => [name, JSON.parse(simple ?? "")]);
  const once = Object.entries(wanted).map(([name, limit]) => [name, { limit, period: 60 }]);
  expect(numbers).toEqual([...once, ...once, ...once]);
  expect(new Set(found.map(([, , id]) => id)).size).toBe(15); // the same id would count together
});

test("over the limit it says how long to wait", async () => {
  const full = { MESSAGES_PER_BOT: { limit: async () => ({ success: false }) } };
  await expect(checkSpeed(full, "messagesPerBot", "bot")).rejects.toMatchObject({
    code: "RATE_LIMITED",
    retryAfter: 60,
  });
});

test("when Cloudflare can't count, people get through and we say it once", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const broken = { REQUESTS_PER_IP: { limit: () => Promise.reject(new Error("10.1.2.3 failed")) } };
  await checkSpeed(broken, "requestsPerIp", "10.1.2.3");
  await checkSpeed({}, "newChatsPerIp", "10.1.2.3");
  expect(log.mock.calls).toEqual([['{"event":"no_speed_limit","limit":"REQUESTS_PER_IP"}']]);
  log.mockRestore();
});

test("an IPv6 address counts by its first half", () => {
  expect(ipKey("203.0.113.7")).toBe("203.0.113.7");
  expect(ipKey("2401:4900:1c5a:12:aaaa:bbbb:cccc:dddd")).toBe("2401:4900:1c5a:12");
  expect(ipKey("2401:4900:1c5a:0012::1")).toBe("2401:4900:1c5a:12");
  expect(ipKey("2401:4900::1")).toBe("2401:4900:0:0");
  expect(ipKey("2401:4900:0:0:1::")).toBe("2401:4900:0:0");
  expect(ipKey("::1")).toBe("0:0:0:0");
});
