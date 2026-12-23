import { parseEnv } from "@plugreply/shared/env";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { writeEmail } from "../src/emails";
import { settings } from "../src/env";
import { resend } from "../src/send-email";
import config from "../wrangler.jsonc?raw";
import { discoverMessage, setUp, text } from "./fakes";

const alertId = "66666666-6666-4666-8666-666666666666";
const message = { type: "alert", alertId };
const ready = {
  kind: "learn_done" as const,
  attempts: 0,
  email: "priya@owner.example",
  storeName: "Kaveri Crafts",
  websiteUrl: "https://www.priya.example.in",
  pages: 45,
};
const site = { "priya.example.in/": text("We sell brass lamps and silk sarees in Chennai.") };

/** A Worker with one email that waits, and Resend's answers. */
function withEmail(answer: () => Response | Promise<Response> = () => Response.json({ id: "1" })) {
  const world = setUp(site);
  world.alerts.set(alertId, { ...ready, status: "pending", error: null, tryAfter: 0 });
  const fetch = vi.fn(async (_url: unknown, _init?: RequestInit) => answer());
  world.deps.sendEmail = resend({
    apiKey: "re_test",
    from: "PlugReply <hello@app.example>",
    fetch: fetch as unknown as typeof globalThis.fetch,
  });
  return { ...world, fetch, now: () => world.alerts.get(alertId) };
}
const refusal = (status: number, name: string) => () =>
  Response.json({ statusCode: status, name, message: "priya@owner.example is bad" }, { status });

const lines: unknown[] = [];
const logged = () => JSON.stringify(lines);
beforeEach(() => {
  lines.length = 0;
  for (const level of ["log", "warn", "error"] as const) {
    vi.spyOn(console, level).mockImplementation((line) => void lines.push(line));
  }
});
afterEach(() => {
  // Whatever happened, no line has the address, the business's name or Resend's own words.
  expect(logged()).not.toMatch(/owner\.example|Kaveri|is bad/);
  vi.restoreAllMocks();
});

test("an email is sent once, also when its message comes twice", async () => {
  const world = withEmail();
  expect(await world.deliver(message)).toBe("closed");
  expect(await world.deliver(message)).toBe("closed");
  expect(world.now()).toMatchObject({ status: "sent", error: null });
  expect(world.fetch).toHaveBeenCalledOnce();
  const [url, init] = world.fetch.mock.calls[0] ?? [];
  expect(url).toBe("https://api.resend.com/emails");
  const headers = new Headers(init?.headers);
  expect(headers.get("authorization")).toBe("Bearer re_test");
  expect(headers.get("idempotency-key")).toBe(alertId);
  expect(headers.get("user-agent")).toBeTruthy();
  expect(JSON.parse(String(init?.body))).toMatchObject({
    from: "PlugReply <hello@app.example>",
    to: "priya@owner.example",
    subject: "Your bot is ready",
  });
  expect(logged()).toContain(alertId);
});

test("two messages at the same moment send one email", async () => {
  const world = withEmail(async () => {
    await new Promise((done) => setTimeout(done, 20));
    return Response.json({ id: "1" });
  });
  await Promise.all([world.deliver(message), world.deliver(message)]);
  expect(world.fetch).toHaveBeenCalledOnce();
  expect(world.now()?.status).toBe("sent");
});

test("when Resend is down or slow the email waits, longer every time, and goes later", async () => {
  for (const answer of [
    refusal(500, "application_error"),
    refusal(429, "rate_limit_exceeded"),
    refusal(409, "concurrent_idempotent_requests"),
    () => new Response("<h1>Bad gateway</h1>", { status: 502 }),
    () => Promise.reject(new DOMException("Too slow", "TimeoutError")),
  ]) {
    const world = withEmail(answer);
    const waits: number[] = [];
    for (const attempt of [1, 2, 3, 4]) {
      // Only the 4th isn't asked back: then the next message about learning finds the email.
      expect(await world.deliver(message, attempt)).toBe(attempt < 4 ? "again" : "closed");
      expect(await world.deliver(message)).toBe("closed"); // too early
      waits.push((world.now()?.tryAfter ?? 0) - world.clock.seconds);
      world.clock.seconds = world.now()?.tryAfter ?? 0;
    }
    expect(waits).toEqual([60, 300, 1500, 7500]);
    expect(world.fetch).toHaveBeenCalledTimes(4);
    expect(world.now()?.status).toBe("pending");
    world.fetch.mockResolvedValue(Response.json({ id: "1" }));
    await world.deliver(message);
    expect(world.now()?.status).toBe("sent");
  }
});

test("the queue brings a message back only after the email's own wait", async () => {
  const world = withEmail(refusal(500, "application_error"));
  const { consume } = await import("../src/consume");
  const one = { body: message, attempts: 1, ack: vi.fn(), retry: vi.fn() };
  const batch = { queue: "learn-pages", messages: [one] } as unknown as MessageBatch;
  await consume(batch, world.deps);
  expect(one.retry).toHaveBeenCalledWith({ delaySeconds: 65 });
  // The database is down when we write that it was sent: not before the 5 minutes of the claim are over.
  world.clock.seconds = 60;
  world.fetch.mockResolvedValue(Response.json({ id: "1" }));
  vi.mocked(world.deps.store.finishAlert).mockRejectedValueOnce(new Error("NO_ANSWER"));
  await consume(batch, world.deps);
  expect(one.retry).toHaveBeenLastCalledWith({ delaySeconds: 305 });
});

test("an address that is refused is marked, and never tried again", async () => {
  for (const [status, name] of [
    [422, "validation_error"],
    [400, "validation_error"],
  ] as const) {
    const world = withEmail(refusal(status, name));
    expect(await world.deliver(message)).toBe("closed");
    expect(world.now()).toMatchObject({ status: "failed", error: `${status} ${name}` });
    await world.deliver(message);
    expect(world.fetch).toHaveBeenCalledOnce();
  }
  const world = withEmail();
  Object.assign(world.now() ?? {}, { email: null });
  await world.deliver(message);
  expect(world.now()).toMatchObject({ status: "failed", error: "no_address" });
});

test("a wrong key, or a day without emails left, isn't the address's fault: it waits for hours", async () => {
  for (const [status, name] of [
    [401, "validation_error"],
    [403, "restricted_api_key"],
    [429, "daily_quota_exceeded"],
    [429, "monthly_quota_exceeded"],
  ] as const) {
    const world = withEmail(refusal(status, name));
    expect(await world.deliver(message)).toBe("again");
    expect(world.now()).toMatchObject({ status: "pending", tryAfter: 6 * 60 * 60 });
    expect(logged()).toContain(`${status} ${name}`);
  }
});

test("an email that Resend took before, under another name of the business, isn't sent again", async () => {
  const world = withEmail(refusal(409, "invalid_idempotent_request"));
  await world.deliver(message);
  expect(world.now()?.status).toBe("sent");
});

test("a dead message leaves the email waiting", async () => {
  const world = withEmail();
  expect(await world.deliver(message, 1, "learn-dlq-dev")).toBe("closed");
  expect(world.now()?.status).toBe("pending");
  expect(world.fetch).not.toHaveBeenCalled();
});

test("without a key emails wait, and learning goes on", async () => {
  const world = withEmail();
  world.deps.sendEmail = undefined;
  expect(await world.deliver(message)).toBe("closed");
  expect(world.now()).toMatchObject({ status: "pending", attempts: 0 });
  await world.runAll();
  expect(world.job.status).toBe("done");
  expect(world.deps.store.waitingAlerts).not.toHaveBeenCalled();
});

test("a message about learning puts the waiting emails in the queue, and they are sent", async () => {
  const world = withEmail();
  await world.runAll();
  expect(world.job.status).toBe("done");
  expect(world.now()?.status).toBe("sent");
  expect(world.fetch).toHaveBeenCalledOnce();
});

test("learning goes on when the emails can't be asked for, or the queue refuses them", async () => {
  const world = withEmail();
  vi.mocked(world.deps.store.waitingAlerts).mockRejectedValue(new Error("NO_ANSWER"));
  await world.runAll();
  expect(world.job.status).toBe("done");

  const other = withEmail();
  other.sendBatch.mockImplementation(async () => {
    throw new Error("Queue is full");
  });
  expect(await other.deliver({ type: "faq", sourceId: alertId })).toBe("closed");
  expect(logged()).toContain("alerts_not_queued");
  expect(other.now()?.status).toBe("pending");
});

test("nothing is waiting: no message", async () => {
  const world = setUp(site);
  await world.deliver(discoverMessage);
  expect(world.sent.map(({ body }) => body.type)).toEqual(["page"]);
});

test("the words", () => {
  const app = "https://app.example";
  const words = (more: Partial<Parameters<typeof writeEmail>[0]> = {}) =>
    writeEmail({ ...ready, ...more }, app).text;
  expect(words()).toBe(`Your bot is ready

The bot of Kaveri Crafts has read 45 pages of your website. See what it knows, and add answers of your own.

See what it knows: https://app.example/app/bot/knows

We send this email only once.
`);
  expect(words({ pages: 1 })).toContain("has read 1 page of your website.");
  expect(words({ pages: 0 })).toContain("has learned what you added.");
  expect(words({ kind: "bot_live" })).toBe(`Your bot is live

The chat button is on priya.example.in. Visitors can now chat with the bot of Kaveri Crafts.

Open PlugReply: https://app.example/app

We send this email only once.
`);
  // One button, to the dashboard, and the same words in both forms.
  for (const kind of ["learn_done", "bot_live"] as const) {
    const { html, text: plain, subject } = writeEmail({ ...ready, kind }, app);
    expect(html.match(/href="[^"]*"/g)).toHaveLength(1);
    expect(html).toMatch(/href="https:\/\/app\.example\/app/);
    for (const line of plain.split("\n\n").slice(0, 2)) expect(html).toContain(line);
    expect(plain.startsWith(subject)).toBe(true);
    // docs/01, the words we never show
    expect(plain).not.toMatch(/\bAI\b|crawl|embed|token|knowledge base|widget|install/i);
  }
});

test("a business's name is only text", () => {
  const storeName = `<img src=x onerror="alert(1)">\n & 'Sons'`;
  const { html, text: plain, subject } = writeEmail({ ...ready, storeName }, "https://app.example");
  expect(html).not.toContain("<img");
  expect(html).toContain(
    "The bot of &#60;img src=x onerror=&#34;alert(1)&#34;&#62; &#38; &#39;Sons&#39; has read",
  );
  expect(plain).toContain(`The bot of <img src=x onerror="alert(1)"> & 'Sons' has read`);
  expect(subject).toBe("Your bot is ready");
});

test("a computer can't send real email, and dev starts without a key", () => {
  const local = {
    APP_ENV: "local",
    APP_URL: "http://localhost:3000",
    SUPABASE_URL: "http://127.0.0.1:54621",
    SUPABASE_SECRET_KEY: "fake",
    AI_EMBED_MODEL: "fake",
  };
  expect(() => parseEnv(settings, { ...local, RESEND_API_KEY: "re_1" })).toThrow("RESEND_API_KEY");
  const from = /"EMAIL_FROM": "(.+)"/.exec(config.slice(config.indexOf('"env": {')))?.[1];
  const dev = { ...local, APP_ENV: "dev", AI_EMBED_MODEL: "@cf/baai/bge-m3", EMAIL_FROM: from };
  expect(() => parseEnv(settings, dev)).not.toThrow();
  expect(() => parseEnv(settings, { ...dev, RESEND_API_KEY: "" })).not.toThrow();
  expect(() => parseEnv(settings, { ...dev, EMAIL_FROM: "hello" })).toThrow("EMAIL_FROM");
});
