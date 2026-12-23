import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { botRow, fakeEdge, ids, newKey, send } from "./fakes";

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
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const ip = "203.0.113.77";
const body = {
  publicKey: newKey(),
  origin: "https://yourshop.in",
  pageUrl: "https://yourshop.in/order/9876543210?email=priya@example.com",
  visitorId: ids.visitor,
  turnstileToken: "human-token",
};
const start = (more = {}, headers = {}) =>
  send("/api/v1/session", { body: { ...body, ...more }, headers, ip });

test("one line for each request, with the pattern and never the address", async () => {
  fakeEdge();
  const response = await start();
  expect(lines.map((line) => JSON.parse(line))).toEqual([
    {
      requestId: response.headers.get("x-request-id"),
      route: "POST /api/v1/session",
      status: 200,
      ms: expect.any(Number),
      botId: ids.bot,
      accountId: ids.account,
      outcome: "ok",
    },
  ]);

  lines.length = 0;
  await send(`/w/${newKey()}?name=Priya`);
  await send("/priya@example.com");
  await send("/api/v1/health");
  const seen = lines.map((line) => JSON.parse(line));
  expect(seen.map((line) => [line.route, line.status, line.outcome])).toEqual([
    ["GET /w/:publicKey", 200, "ok"],
    ["unknown", 404, "NOT_FOUND"],
    ["GET /api/v1/health", 200, "ok"],
  ]);
});

test("the line says why a chat didn't start", async () => {
  fakeEdge({
    siteverify: () => Response.json({ success: false, "error-codes": ["invalid-input-secret"] }),
  });
  await start();
  expect(JSON.parse(lines[0] ?? "")).toMatchObject({
    status: 403,
    outcome: "TURNSTILE_FAILED",
    reason: "invalid-input-secret",
  });
});

test("a saved look says whose bot it is, a refusal too, and only here", async () => {
  fakeEdge();
  const key = newKey();
  for (const Origin of ["https://yourshop.in", "https://evil.com"]) {
    lines.length = 0;
    await send(`/api/v1/config/${key}`, { headers: { Origin } });
    const response = await send(`/api/v1/config/${key}`, { headers: { Origin } });
    const [first, second] = lines.map((line) => JSON.parse(line));
    expect(first).toMatchObject({ botId: ids.bot, accountId: ids.account });
    expect(second).toMatchObject({ botId: ids.bot, accountId: ids.account });
    expect(await response.text()).not.toMatch(new RegExp(`${ids.bot}|${ids.account}`));
  }
  await send(`/api/v1/config/${key}`, { headers: { Origin: "https://yourshop.in" } });
  expect(JSON.parse(lines.at(-1) ?? "").outcome).toBe("saved");
});

test("our own trouble is an error line, and a visitor's isn't", async () => {
  fakeEdge();
  await start({ origin: "https://evil.com" });
  expect(errors).toEqual([]);
  fakeEdge({ resolve_bot: () => Promise.reject(new Error("down")) });
  await start();
  expect(errors).toHaveLength(1);
});

test("no secret, internet address, pass or typed text in any line, whatever goes wrong", async () => {
  const secret = "duplicate key: priya@example.com wrote 'call 9876543210'";
  const refusal = () =>
    Response.json({ code: "23505", message: secret, details: secret }, { status: 409 });
  let token = "";
  const steps = [
    async () => {
      fakeEdge();
      ({ token } = await (await start()).json<{ token: string }>());
      await send(`/api/v1/config/${newKey()}`, { headers: { Origin: "https://yourshop.in" }, ip });
      await send(`/api/v1/config/${newKey()}`, {
        headers: { Origin: "https://priya.example" },
        ip,
      });
      await start({ pageUrl: "priya@example.com" });
      await start({ "priya@example.com": 1 });
    },
    async () => {
      fakeEdge({ start_conversation: refusal, mark_bot_seen: refusal });
      await start();
      await send(`/api/v1/config/${newKey()}`, { headers: { Origin: "https://yourshop.in" }, ip });
    },
    async () => {
      fakeEdge({ my_account_id: () => Response.json(null) });
      const headers = { Authorization: "Bearer owners-token" };
      await start({ preview: true, origin: "https://app.example" }, headers);
    },
    async () => {
      fakeEdge({ resolve_bot: () => Response.json([{ ...botRow, languages: null }]) }); // our own mistake
      await send(`/api/v1/config/${newKey()}`, { headers: { Origin: "https://yourshop.in" }, ip });
    },
    async () => {
      fakeEdge({ resolve_bot: () => Promise.reject(new Error(secret)) });
      await start();
    },
  ];
  for (const step of steps) await step();

  expect(token.length).toBeGreaterThan(100);
  const all = lines.join("\n");
  expect(lines).toHaveLength(11);
  for (const never of [
    ip,
    "203.0.113",
    "priya",
    "9876543210",
    "Asha",
    "Vanakkam",
    "human-token",
    "owners-token",
    token,
    "made-up",
    "fakefake",
    ids.visitor,
    "pk_",
    "duplicate key",
  ]) {
    expect(all).not.toContain(never);
  }
  expect(all).toContain('"reason":"DbError 23505"');
  expect(all).toContain('"reason":"TypeError"');
});
