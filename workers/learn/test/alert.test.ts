import type { Alert } from "@bellreply/db/functions";
import { parseEnv } from "@bellreply/shared/env";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { writeEmail } from "../src/emails";
import { settings } from "../src/env";
import { createSender, resend } from "../src/send-email";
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
const to = { attempts: 0, email: "priya@owner.example" };
const usage = { ...to, used: 1600, limit: 2000, planName: "Starter", resetsOn: "2027-01-14" };
// 8 in the evening in London, the 17th in India
const unpaid = { ...to, planName: "Starter", endsAt: "2027-01-16T20:00:00+00:00" };
const smaller = { ...to, planName: "Free", chatsGoOn: "2027-02-13" };
const aboutPlans: Alert[] = [
  { ...usage, kind: "usage_80" },
  { ...usage, used: 2000, kind: "usage_100" },
  { ...unpaid, kind: "payment_failed" },
  { ...smaller, kind: "plan_smaller" },
];
const enquiry = { ...to, kind: "new_enquiry" as const, isLast: false };
// Just after midnight in India: the 8th there, still the 7th in London
const deleted = { ...to, kind: "account_deleted" as const, endsAt: "2027-01-07T18:30:01+00:00" };
const letIn = { ...to, kind: "let_in" as const, hasWebsite: true };
const site = { "priya.example.in/": text("We sell brass lamps and silk sarees in Chennai.") };

/** A Worker with one email that waits, and Resend's answers. */
function withEmail(answer: () => Response | Promise<Response> = () => Response.json({ id: "1" })) {
  const world = setUp(site);
  world.alerts.set(alertId, { ...ready, status: "pending", error: null, tryAfter: 0 });
  const fetch = vi.fn(async (_url: unknown, _init?: RequestInit) => answer());
  world.deps.sendEmail = resend({
    apiKey: "re_test",
    from: "BellReply <hello@app.example>",
    replyTo: "help@app.example",
    fetch: fetch as unknown as typeof globalThis.fetch,
  });
  return { ...world, fetch, now: () => world.alerts.get(alertId) };
}
const refusal = (status: number, name: string) => () =>
  Response.json({ statusCode: status, name, message: "priya@owner.example is bad" }, { status });

const lines: unknown[] = [];
// An error in a line shows its words in Cloudflare's logs, but JSON leaves them out.
const logged = () =>
  JSON.stringify(lines, (_key, value) => (value instanceof Error ? String(value) : value));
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
    from: "BellReply <hello@app.example>",
    reply_to: "help@app.example",
    to: "priya@owner.example",
    subject: "Your bot is ready",
  });
  expect(logged()).toContain(alertId);
});

test.each([...aboutPlans, enquiry, deleted, letIn])(
  "the email $kind is sent, without a business's name",
  async (alert) => {
    const world = withEmail();
    world.alerts.set(alertId, { ...alert, status: "pending", error: null, tryAfter: 0 });
    expect(await world.deliver(message)).toBe("closed");
    expect(world.now()?.status).toBe("sent");
    const body = String(world.fetch.mock.calls[0]?.[1]?.body);
    expect(JSON.parse(body).to).toBe("priya@owner.example");
    expect(body).not.toMatch(/undefined|null|Invalid/);
  },
);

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
  const refused = withEmail(refusal(422, "validation_error"));
  expect(await refused.deliver(message)).toBe("closed");
  expect(refused.now()).toMatchObject({ status: "failed", error: "422 validation_error" });
  await refused.deliver(message);
  expect(refused.fetch).toHaveBeenCalledOnce();

  const world = withEmail();
  Object.assign(world.now() ?? {}, { email: null });
  await world.deliver(message);
  expect(world.now()).toMatchObject({ status: "failed", error: "no_address" });
});

test("a wrong key, or a day without emails left, isn't the address's fault: it waits for hours", async () => {
  for (const [status, name] of [
    [400, "validation_error"], // a malformed key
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

test("Resend gets 10 seconds to answer", async () => {
  const timer = new AbortController();
  const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(timer.signal);
  const world = withEmail();
  world.fetch.mockImplementation(
    (_url, init) =>
      new Promise((_done, fail) => {
        init?.signal?.addEventListener("abort", () => fail(new Error("Too slow")));
        timer.abort();
      }),
  );
  expect(await world.deliver(message)).toBe("again");
  expect(timeout).toHaveBeenCalledWith(10_000);
  expect(world.now()).toMatchObject({ status: "pending", error: "no_answer" });
});

test("a message whose worker died comes back when the email is free again", async () => {
  const world = withEmail();
  await world.deps.store.claimAlert({ alertId }); // the first try got this far
  world.clock.seconds = 20;
  const { consume } = await import("../src/consume");
  const again = { body: message, attempts: 2, ack: vi.fn(), retry: vi.fn() };
  const batch = { queue: "learn-pages", messages: [again] } as unknown as MessageBatch;
  await consume(batch, world.deps);
  expect(again.ack).not.toHaveBeenCalled();
  expect(again.retry).toHaveBeenCalledWith({ delaySeconds: 285 });
  expect(world.fetch).not.toHaveBeenCalled();
  world.clock.seconds += 285;
  await consume(batch, world.deps);
  expect(world.now()?.status).toBe("sent");
});

test("the database's own words never reach the log", async () => {
  const world = withEmail();
  const error = new Error('Key (email)=(priya@owner.example) of "Kaveri Crafts" is bad');
  vi.mocked(world.deps.store.claimAlert).mockRejectedValueOnce(error);
  expect(await world.deliver(message)).toBe("again");
  vi.mocked(world.deps.store.alertsToQueue).mockRejectedValueOnce(error);
  expect(await world.deliver({ type: "faq", sourceId: alertId })).toBe("closed");
  expect(lines).toHaveLength(3); // afterEach reads them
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
  expect(world.deps.store.alertsToQueue).not.toHaveBeenCalled();
});

test("a message about learning puts the waiting emails in the queue, and they are sent", async () => {
  const world = withEmail();
  await world.runAll();
  expect(world.job.status).toBe("done");
  expect(world.now()?.status).toBe("sent");
  expect(world.fetch).toHaveBeenCalledOnce();
});

test("20 pages put a waiting email in the queue once", async () => {
  const pages = Array.from({ length: 20 }, (_, n) => [
    `priya.example.in/${n}`,
    site["priya.example.in/"],
  ]);
  const home = `<a href="/0">0</a>${pages.map((_, n) => `<a href="/${n}">${n}</a>`).join("")}`;
  const world = setUp({ ...Object.fromEntries(pages), "priya.example.in/": text(home) });
  world.alerts.set(alertId, { ...ready, status: "pending", error: null, tryAfter: 0 });
  await world.deliver(discoverMessage);
  const waiting = world.sent.splice(0);
  for (const { body } of waiting.filter(({ body }) => body.type === "page"))
    await world.deliver(body);
  expect(waiting.length).toBeGreaterThan(20);
  const queued = [...waiting, ...world.sent].filter(({ body }) => body.type === "alert");
  expect(queued).toHaveLength(1);
});

test("learning goes on when the emails can't be asked for, or the queue refuses them", async () => {
  const world = withEmail();
  vi.mocked(world.deps.store.alertsToQueue).mockRejectedValue(new Error("NO_ANSWER"));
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
  const words = (more: Partial<typeof ready> | { kind: "bot_live" } = {}) =>
    writeEmail({ ...ready, ...more }, app).text;
  expect(words()).toBe(`Your bot is ready

The bot of Kaveri Crafts has read 45 pages of your website. Try asking it a question.

Try your bot: https://app.example/app/bot/try

We send this email only once.
`);
  expect(words({ pages: 1 })).toContain("has read 1 page of your website.");
  expect(words({ pages: 0 })).toContain("has learned what you added.");
  expect(words({ kind: "bot_live" })).toBe(`Your bot is live

The chat button is on your website. Visitors can now chat with the bot of Kaveri Crafts.

Open BellReply: https://app.example/app

We send this email only once.
`);
  expect(aboutPlans.map((alert) => writeEmail(alert, app).text)).toEqual([
    `You're running low on messages

Your bot has used 1,600 of the 2,000 messages in your Starter plan. You get new messages on 14 January. When no messages are left, your bot can't answer. Visitors then see your contact buttons, if you added a WhatsApp number or email in "Your bot".

Open Plan and billing: https://app.example/app/plan

You get this email because you have a BellReply account.
`,
    `This month's messages are used up

Your bot has used all 2,000 messages in your Starter plan. Visitors now see your contact buttons, if you added a WhatsApp number or email in "Your bot". Your bot answers again on 14 January, when you get new messages.

Open Plan and billing: https://app.example/app/plan

You get this email because you have a BellReply account.
`,
    `Your payment didn't go through

Your Starter plan stays until 17 January. To keep it, please update your payment before then. If not, you move to the Free plan.

Update payment: https://app.example/app/plan

You get this email because you have a BellReply account.
`,
    `Some of your old chats will be deleted

You're on the Free plan now. Chats that are older than this plan keeps will be deleted from 13 February. You can't download chats, so please copy what you need before then. Your enquiries stay.

Open Plan and billing: https://app.example/app/plan

You get this email because you have a BellReply account.
`,
  ]);
  const enquiries = [enquiry, { ...enquiry, isLast: true }];
  expect(enquiries.map((alert) => writeEmail(alert, app).text)).toEqual([
    `You have a new enquiry

A visitor left their details in the chat on your website.

Open Enquiries: https://app.example/app/leads

You get this email because you have a BellReply account.
`,
    `You have a new enquiry

A visitor left their details in the chat on your website. We send at most 5 of these emails a day, so more enquiries may be waiting.

Open Enquiries: https://app.example/app/leads

You get this email because you have a BellReply account.
`,
  ]);
  expect(writeEmail(deleted, app).text).toBe(`Your account will be deleted

Your BellReply account will be deleted after 8 January. If this wasn't you, sign in and press Keep my account.

Open BellReply: https://app.example/app

You get this email because you have a BellReply account.
`);
  expect(writeEmail(letIn, app).text).toBe(`You can start with BellReply now

Your place is ready. It takes a few minutes. Your website is filled in already.

Start: https://app.example/app

We send this email only once.
`);
  expect(writeEmail({ ...letIn, hasWebsite: false }, app).text).not.toContain("website");
  // One button, to the dashboard, and the same words in both forms.
  const live = { ...ready, kind: "bot_live" as const };
  for (const alert of [ready, live, ...aboutPlans, ...enquiries, deleted, letIn]) {
    const { html, text: plain, subject } = writeEmail(alert, app);
    expect(html.match(/href="[^"]*"/g)).toHaveLength(1);
    expect(html).toMatch(/href="https:\/\/app\.example\/app/);
    for (const line of plain.split("\n\n").slice(0, 2)) {
      expect(html).toContain(line.replaceAll("'", "&#39;").replaceAll('"', "&#34;"));
    }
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

test("signs that nobody sees are taken out of the name, but not the ones that join Hindi letters", () => {
  const plain = (storeName: string) => writeEmail({ ...ready, storeName }, "https://app.example");
  const { html, text: words } = plain("\u202eKaveri\u200f \u2066Crafts\u2069\ufeff\u200b");
  for (const form of [html, words]) {
    expect(form).toContain("The bot of Kaveri Crafts has read");
    expect(form).not.toMatch(/\p{Cf}/u);
  }
  expect(plain("क्\u200dष साड़ी").text).toContain("The bot of क्\u200dष साड़ी has read");
});

test("dev sends with its key and From, only when it has a key; a computer never does", async () => {
  const fetch = vi.fn(async (_url: unknown, _init?: RequestInit) => Response.json({ id: "1" }));
  const send = fetch as unknown as typeof globalThis.fetch;
  const shared = {
    APP_URL: "https://app.example",
    SUPABASE_URL: "https://db.example",
    SUPABASE_SECRET_KEY: "fake",
  };
  const dev = {
    ...shared,
    APP_ENV: "dev" as const,
    AI_EMBED_MODEL: "@cf/baai/bge-m3" as const,
    EMAIL_FROM: "BellReply <hello@app.example>",
  };
  const email = { to: "a@b.example", key: "k", subject: "S", html: "H", text: "T" };
  expect(createSender(dev, send)).toBeUndefined();
  expect(createSender({ ...dev, RESEND_API_KEY: "" }, send)).toBeUndefined();
  await createSender({ ...shared, APP_ENV: "local", AI_EMBED_MODEL: "fake" }, send)?.(email);
  expect(fetch).not.toHaveBeenCalled();

  expect(await createSender({ ...dev, RESEND_API_KEY: "re_dev" }, send)?.(email)).toEqual({
    result: "sent",
  });
  const init = fetch.mock.calls[0]?.[1];
  expect(new Headers(init?.headers).get("authorization")).toBe("Bearer re_dev");
  expect(JSON.parse(String(init?.body)).from).toBe("BellReply <hello@app.example>");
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

test("the operator hears once a day that the free AI is used up", async () => {
  const usedUp = { type: "ai_used_up", day: "2027-01-14" };
  const world = withEmail();
  expect(await world.deliver(usedUp)).toBe("closed"); // nobody to write to
  expect(world.fetch).not.toHaveBeenCalled();

  world.deps.operator = {
    APP_ENV: "prod",
    APP_URL: "https://app.example",
    MORNING_EMAIL_TO: "me@owner.example",
  };
  expect(await world.deliver(usedUp)).toBe("closed");
  const [, init] = world.fetch.mock.calls[0] ?? [];
  // Resend sends one email for each key.
  expect(new Headers(init?.headers).get("idempotency-key")).toBe("ai_used_up:prod:2027-01-14");
  expect(JSON.parse(String(init?.body))).toMatchObject({
    to: "me@owner.example",
    subject: "BellReply prod: today's free AI is used up",
  });

  world.fetch.mockImplementation(async () => refusal(500, "application_error")());
  expect(await world.deliver(usedUp)).toBe("again");
  expect(await world.deliver(usedUp, 4)).toBe("closed");
  expect(await world.deliver(usedUp, 1, "learn-dlq-dev")).toBe("closed");
  expect(world.fetch).toHaveBeenCalledTimes(3);
});
