import { limits } from "@plugreply/shared/limits";
import { consentText } from "@plugreply/shared/schemas/leads";
import { afterEach, expect, test, vi } from "vitest";
import { sessionPasses } from "../src/session-pass";
import { dev, ids } from "./fakes";

afterEach(() => void vi.useRealTimers());

const pass = {
  botId: ids.bot,
  accountId: ids.account,
  conversationId: ids.chat,
  visitorId: ids.visitor,
  origin: "https://yourshop.in",
  isPreview: false,
};
const passes = sessionPasses(dev.SESSION_SIGNING_KEY);
const refused = { code: "SESSION_EXPIRED", message: "Please open the chat again." };
const part = (value: unknown) => btoa(JSON.stringify(value)).replace(/=+$/, "");

test("a good pass gives back what was put in", async () => {
  const { token } = await passes.make(pass);
  expect(await passes.read(`Bearer ${token}`)).toEqual(pass);
});

// It goes in a header, and stays in the window's memory.
test.each(["அ", "🪔"])("the sentence for the longest name fits, in %s", async (letter) => {
  const asked = { ...pass, consentText: consentText(letter.repeat(limits.storeName)) };
  const { token } = await passes.make(asked);
  expect(token).toMatch(/^[\w.-]+$/);
  expect(token.length).toBeLessThan(1000);
  expect(await passes.read(`Bearer ${token}`)).toEqual(asked);
});

test("a pass ends after 30 minutes", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-23T10:00:00Z") });
  const { token, expiresAt } = await passes.make(pass);
  expect(expiresAt).toBe("2026-12-23T10:30:00.000Z");
  vi.setSystemTime(new Date("2026-12-23T10:29:59Z"));
  expect(await passes.read(`Bearer ${token}`)).toEqual(pass);
  vi.setSystemTime(new Date("2026-12-23T10:30:00Z"));
  await expect(passes.read(`Bearer ${token}`)).rejects.toMatchObject(refused);
});

test("a missing, false or changed pass is refused, and never repeated in the error", async () => {
  const { token } = await passes.make(pass);
  const [head = "", body = "", signature = ""] = token.split(".");
  const claims = JSON.parse(atob(body));
  const otherBot = part({ ...claims, bid: "99999999-9999-4999-8999-999999999999" });
  const otherKey = await sessionPasses(btoa("x".repeat(32))).make(pass);
  for (const wrong of [
    undefined,
    "",
    "Bearer ",
    "Bearer nonsense",
    `Bearer ${head}.${otherBot}.${signature}`, // another bot's id in a real pass
    `Bearer ${head}.${body}.`,
    `Bearer ${otherKey.token}`,
    `Bearer ${part({ alg: "none", typ: "JWT" })}.${body}.`,
    `Bearer ${part({ alg: "none", typ: "JWT" })}.${body}.${signature}`,
  ]) {
    await expect(passes.read(wrong)).rejects.toMatchObject(refused);
  }
});

test("the right key with another algorithm is refused", async () => {
  const { token } = await passes.make(pass);
  const text = `${part({ alg: "HS512", typ: "JWT" })}.${token.split(".")[1]}`;
  const bytes = Uint8Array.from(atob(dev.SESSION_SIGNING_KEY), (letter) => letter.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    "raw",
    bytes,
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const signed = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text)),
  );
  const signature = btoa(String.fromCharCode(...signed))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  await expect(passes.read(`Bearer ${text}.${signature}`)).rejects.toMatchObject(refused);
});
