import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { env } from "../src/env";
import worker from "../src/index";
import { createSender, resend } from "../src/send-email";
import config from "../wrangler.jsonc?raw";

vi.mock("../src/send-email", { spy: true });

// Through the Worker's own timer and the real Supabase client. Only the network is made up.
const night = new Date("2027-01-07T21:30:00Z");
const crons = [...config.matchAll(/"crons": \[(.*)\]/g)];
const fileKey = (n: number) => `pdf/account-a/${n}.pdf`;

type Step =
  | "end_plans"
  | "delete_chats"
  | "list_files"
  | "delete_files"
  | "forget_files"
  | "read_numbers"
  | "send_morning"
  | "list_emails"
  | "queue";
const steps: Record<string, Step> = {
  "/rest/v1/rpc/end_expired_plans": "end_plans",
  "/rest/v1/rpc/purge_expired_history": "delete_chats",
  "/rest/v1/rpc/list_expired_files": "list_files",
  "/storage/v1/object/private-files": "delete_files",
  "/rest/v1/rpc/forget_expired_files": "forget_files",
  "/rest/v1/rpc/morning_numbers": "read_numbers",
  "/emails": "send_morning",
  "/rest/v1/rpc/alerts_to_queue": "list_emails",
};

/** A Supabase with this much to clean up. `trouble` answers in its place. */
function supabase(
  { plans = 0, chats = 0, files = 0 },
  trouble: (step: Step, call: number) => Response | Promise<Response> | undefined = () => undefined,
) {
  const world = {
    plans,
    chats,
    /** A plan that ends writes an email. */
    emails: [] as string[],
    queued: [] as unknown[],
    /** What Resend sent, by its key: the same key twice is one email. */
    mornings: new Map<string | null, { to: string; subject: string; text: string; html: string }>(),
    stored: new Set(Array.from({ length: files }, (_, n) => fileKey(n))),
    listed: new Set(Array.from({ length: files }, (_, n) => fileKey(n))),
    calls: [] as Step[],
    numbers: {
      ...{ chats: 12, answers: 1040, not_found: 3, ai_answers: 45, enquiries: 2 },
      ...{ failed_pages: 4, failed_emails: 0, database_mb: 31, new_accounts: 2, waiting: 3 },
    },
  };
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const step = steps[new URL(String(input)).pathname];
    if (!step) throw new Error(`Nobody expected ${input}`);
    world.calls.push(step);
    const answer = trouble(step, world.calls.filter((call) => call === step).length);
    if (answer) return answer;
    const body = JSON.parse(String(init?.body ?? "{}"));
    if (step === "end_plans") {
      const ended = world.plans;
      world.plans = 0;
      world.emails = Array.from({ length: ended }, (_, n) => `email-${n}`);
      return Response.json([{ ended, overdue: 2 }]);
    }
    if (step === "read_numbers") return Response.json([world.numbers]);
    if (step === "send_morning") {
      const key = new Headers(init?.headers).get("idempotency-key");
      const isOther = world.mornings.has(key) && world.mornings.get(key)?.text !== body.text;
      if (isOther) return Response.json({ name: "invalid_idempotent_request" }, { status: 409 });
      world.mornings.set(key, body);
      return Response.json({ id: "1" });
    }
    if (step === "list_emails") return Response.json(world.emails.splice(0, 10));
    if (step === "delete_chats") {
      const deleted = Math.min(world.chats, 200);
      world.chats -= deleted;
      return Response.json(deleted);
    }
    if (step === "list_files") return Response.json([...world.listed].slice(0, 100));
    if (step === "delete_files") {
      for (const key of body.prefixes) world.stored.delete(key);
      return Response.json([]);
    }
    for (const key of body.p_file_keys) {
      expect(world.stored.has(key)).toBe(false); // or its name is lost, and the file stays for ever
      world.listed.delete(key);
    }
    return new Response(null, { status: 204 });
  });
  const queue = {
    sendBatch: async (messages: Iterable<MessageSendRequest>) => {
      world.calls.push("queue");
      world.queued.push(...[...messages].map(({ body }) => body));
    },
  };
  const bindings = { LEARN_QUEUE: queue } as unknown as Bindings;
  return Object.assign(world, { run: () => worker.scheduled({} as ScheduledController, bindings) });
}

const lines: unknown[] = [];
/** The lines about the morning email, on their own. */
const morningLines: unknown[] = [];
beforeEach(() => {
  vi.useFakeTimers({ now: night });
  lines.length = 0;
  morningLines.length = 0;
  for (const level of ["log", "warn", "error"] as const) {
    vi.spyOn(console, level).mockImplementation((line) => {
      (String(line.event).startsWith("morning") ? morningLines : lines).push(line);
    });
  }
});
/** With the secret, and with the real sender: only the network is made up. */
function wantMorning() {
  env.MORNING_EMAIL_TO = "me@operator.example";
  vi.mocked(createSender).mockImplementation((_env, fetch) =>
    resend({ apiKey: "re_test", from: "BellReply <hello@app.example>", fetch }),
  );
}
afterEach(() => {
  // Whatever happened, no line names a file, an account or Supabase's own words.
  expect(JSON.stringify([lines, morningLines])).not.toMatch(
    /pdf\/|account-a|is broken|operator\.example/,
  );
  delete env.MORNING_EMAIL_TO;
  vi.mocked(createSender).mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("the timer rings at 3 at night in India, and only where it is deployed", () => {
  expect(crons.map((found) => found[1])).toEqual(['"30 21 * * *"', '"30 21 * * *"']); // dev, prod
  expect(crons[0]?.index).toBeGreaterThan(config.indexOf('"env": {'));
  const inIndia = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    timeStyle: "short",
  });
  expect(inIndia.format(night)).toBe("03:00");
});

test("a normal night: plans end, the old chats go, then the files that are left over", async () => {
  const world = supabase({ plans: 3, chats: 250, files: 130 });
  await world.run();
  expect(world).toMatchObject({ plans: 0, chats: 0, stored: new Set(), listed: new Set() });
  expect(world.calls).toEqual([
    ...["end_plans", "delete_chats", "delete_chats", "delete_chats"],
    ...["list_files", "delete_files", "forget_files"],
    ...["list_files", "delete_files", "forget_files"],
    ...["list_files", "list_emails", "queue"],
  ]);
  expect(lines).toEqual([
    { event: "clean_up", ended: 3, overdue: 2, chats: 250, files: 130, ms: 0 },
  ]);
});

test("nothing to do: four questions and one line", async () => {
  const world = supabase({});
  await world.run();
  expect(world.calls).toEqual(["end_plans", "delete_chats", "list_files", "list_emails"]);
  expect(lines).toEqual([{ event: "clean_up", ended: 0, overdue: 2, chats: 0, files: 0, ms: 0 }]);
});

test("more than one night's work: it stops under 50 calls, and the next night goes on", async () => {
  wantMorning();
  const world = supabase({ plans: 12, chats: 4300, files: 850 }, (step, call) =>
    step === "send_morning" && call === 1 ? broken() : undefined,
  );
  const running = world.run();
  await vi.advanceTimersByTimeAsync(5000);
  await running;
  expect(world.chats).toBe(300);
  expect(world.stored.size).toBe(150);
  // Everything it can ever ask, with a second try for the morning email: Cloudflare allows 50
  expect(world.calls).toHaveLength(47);
  expect(world.queued).toHaveLength(10);
  await world.run();
  expect(world).toMatchObject({ chats: 0, stored: new Set(), listed: new Set() });
  expect(lines).toEqual([
    { event: "clean_up", ended: 12, overdue: 2, chats: 4000, files: 700, ms: 0 },
    { event: "clean_up", ended: 0, overdue: 2, chats: 300, files: 150, ms: 0 },
  ]);
});

const broken = () =>
  Response.json({ code: "57014", message: `${fileKey(1)} is broken` }, { status: 500 });

// Each step fails at its second call, or at its only one. `left` is what the next night finds.
test.each([
  { step: "delete_chats", call: 2, done: { chats: 200, files: 130 }, left: [50, 0, 0] },
  { step: "list_files", call: 2, done: { chats: 250, files: 100 }, left: [0, 30, 30] },
  { step: "delete_files", call: 2, done: { chats: 250, files: 100 }, left: [0, 30, 30] },
  { step: "forget_files", call: 2, done: { chats: 250, files: 130 }, left: [0, 0, 30] },
  { step: "delete_chats", call: 1, done: { chats: 0, files: 130 }, left: [250, 0, 0] },
  { step: "delete_files", call: 1, done: { chats: 250, files: 0 }, left: [0, 130, 130] },
])("$step fails at call $call: that part stops, the others don't", async (failure) => {
  const { step, call, done, left } = failure;
  const world = supabase({ chats: 250, files: 130 }, (now, nth) =>
    now === step && nth === call ? broken() : undefined,
  );
  await world.run();
  expect([world.chats, world.stored.size, world.listed.size]).toEqual(left);
  expect(world.calls.filter((now) => now === step)).toHaveLength(call); // not asked again tonight
  expect(lines).toEqual([
    {
      event: "clean_up_failed",
      step,
      name: step === "delete_files" ? "FileError" : "DbError",
      code: step === "delete_files" ? expect.any(String) : "57014",
    },
    { event: "clean_up", ended: 0, overdue: 2, ...done, ms: 0 },
  ]);

  await world.run(); // the next night does the rest
  expect(world).toMatchObject({ chats: 0, stored: new Set(), listed: new Set() });
});

test("no internet at all: every part says so, and the run still ends", async () => {
  const world = supabase({ chats: 1, files: 1 }, () => Promise.reject(new TypeError("is broken")));
  await world.run();
  expect(lines).toMatchObject([
    { event: "clean_up_failed", step: "end_plans", name: "DbError" },
    { event: "clean_up_failed", step: "delete_chats", name: "DbError" },
    { event: "clean_up_failed", step: "list_files", name: "DbError" },
    { event: "clean_up", ended: 0, overdue: 0, chats: 0, files: 0 },
    { event: "alerts_not_queued", name: "DbError" },
  ]);
});

test.each(["end_plans", "delete_chats", "delete_files"] as const)(
  "%s never answers: after 10 seconds the run goes on without it",
  async (step) => {
    const world = supabase({ chats: 5, files: 5 }, (now) =>
      now === step ? new Promise<Response>(() => {}) : undefined,
    );
    const running = world.run();
    await vi.advanceTimersByTimeAsync(10_000);
    await running;
    expect(world.listed.size).toBe(step === "delete_files" ? 5 : 0); // not forgotten
    expect(lines).toMatchObject([
      { event: "clean_up_failed", step, name: "TooSlow" },
      { event: "clean_up", ms: 10_000 },
    ]);
  },
);

test("the plans can't be ended: chats, files and emails go on, and the next night ends them", async () => {
  const world = supabase({ plans: 1, chats: 5, files: 5 }, (step, call) =>
    step === "end_plans" && call === 1 ? broken() : undefined,
  );
  await world.run();
  expect(world).toMatchObject({ plans: 1, chats: 0, listed: new Set() });
  expect(world.calls.at(-1)).toBe("list_emails");
  expect(lines).toEqual([
    { event: "clean_up_failed", step: "end_plans", name: "DbError", code: "57014" },
    { event: "clean_up", ended: 0, overdue: 0, chats: 5, files: 5, ms: 0 },
  ]);
  await world.run();
  expect(world.plans).toBe(0);
});

test("the emails of plans that ended tonight go in the queue, last, also when the rest fails", async () => {
  const world = supabase({ plans: 2, chats: 5, files: 5 }, (step) =>
    step === "delete_chats" || step === "list_files" ? broken() : undefined,
  );
  await world.run();
  expect(world.calls.slice(-2)).toEqual(["list_emails", "queue"]);
  expect(world.queued).toEqual([
    { type: "alert", alertId: "email-0" },
    { type: "alert", alertId: "email-1" },
  ]);
});

test("without a key for emails they stay in the database", async () => {
  vi.mocked(createSender).mockReturnValueOnce(undefined);
  const world = supabase({ plans: 2 });
  await world.run();
  expect(world.calls).not.toContain("list_emails");
  expect(world.emails).toHaveLength(2);
});

test("the emails can't be asked for: the run still ends", async () => {
  const world = supabase({}, (step) => (step === "list_emails" ? broken() : undefined));
  await world.run();
  expect(lines).toMatchObject([
    { event: "clean_up" },
    { event: "alerts_not_queued", name: "DbError", code: "57014" },
  ]);
});

test("two runs at the same moment do no harm", async () => {
  const world = supabase({ chats: 450, files: 130 });
  await Promise.all([world.run(), world.run()]);
  expect(world).toMatchObject({ chats: 0, stored: new Set(), listed: new Set() });
  expect(lines).toHaveLength(2);
  const chats = (lines as { chats: number }[]).reduce((sum, line) => sum + line.chats, 0);
  expect(chats).toBe(450);
});

// ---- The morning email ----

const key = "morning:local:2027-01-08"; // 3 at night on the 8th in India, still the 7th for the Worker
const onlyMorning = (world: {
  mornings: Map<string | null, { subject: string; text: string }>;
}) => {
  expect([...world.mornings.keys()]).toEqual([key]);
  return world.mornings.get(key);
};

test("the morning email: only numbers, to the address in the secret", async () => {
  wantMorning();
  const world = supabase({});
  await world.run();
  expect(world.calls).toEqual([
    ...["end_plans", "delete_chats", "list_files"],
    ...["read_numbers", "send_morning", "list_emails"],
  ]);
  expect(onlyMorning(world)).toMatchObject({
    to: "me@operator.example",
    subject: "BellReply local: all is well",
    html: expect.stringContaining("New chats: 12<br>Answers: 1,040<br>"),
    text: `BellReply local: all is well

The last 24 hours
New chats: 12
Answers: 1,040
The bot didn't know: 3
Written by the AI, try-outs too: 45 of about 360
New enquiries: 2
Pages that failed: 4
Emails that failed: 0
Size of the database: 31 of 500 MB
New accounts: 2. Waiting for you: 3
Parts of the clean-up that failed: 0

Open BellReply: http://localhost:3000/app

This email comes each morning. When it doesn't, the work of the night didn't run.
`,
  });
  expect(morningLines).toEqual([{ event: "morning_email", result: "sent" }]);
});

test.each([{ failed_emails: 1 }, { ai_answers: 288 }, { database_mb: 400 }])(
  "%j: please look",
  async (numbers) => {
    wantMorning();
    const world = supabase({});
    Object.assign(world.numbers, numbers);
    await world.run();
    expect(onlyMorning(world)?.subject).toBe("BellReply local: please look");
  },
);

test("the night runs twice: one email, also when the numbers changed meanwhile", async () => {
  wantMorning();
  const world = supabase({});
  await world.run();
  world.numbers.chats++;
  await world.run();
  expect(onlyMorning(world)?.text).toContain("New chats: 12");
  expect(morningLines).toEqual(Array(2).fill({ event: "morning_email", result: "sent" }));
  vi.setSystemTime(night.getTime() + 24 * 60 * 60 * 1000);
  await world.run();
  expect([...world.mornings.keys()]).toEqual([key, "morning:local:2027-01-09"]);
});

test("the morning email goes also when every other part of the night failed, and says so", async () => {
  wantMorning();
  const world = supabase({ plans: 1, chats: 1, files: 1 }, (step) =>
    step === "send_morning" ? undefined : broken(),
  );
  await world.run();
  const email = onlyMorning(world);
  expect(email?.subject).toBe("BellReply local: please look");
  expect(email?.text).toContain(`The numbers of the last 24 hours couldn't be read.
Parts of the clean-up that failed: 3`);
  expect(morningLines).toEqual([
    { event: "morning_numbers_failed", name: "DbError", code: "57014" },
    { event: "morning_email", result: "sent" },
  ]);
});

test("the numbers never come: after 10 seconds the email goes without them", async () => {
  wantMorning();
  const world = supabase({}, (step) =>
    step === "read_numbers" ? new Promise<Response>(() => {}) : undefined,
  );
  const running = world.run();
  await vi.advanceTimersByTimeAsync(10_000);
  await running;
  expect(onlyMorning(world)?.text).toContain("couldn't be read");
  expect(world.calls.at(-1)).toBe("list_emails");
});

test("Resend is down: a second try with the same key, then only a line", async () => {
  wantMorning();
  const world = supabase({ plans: 1 }, (step) => (step === "send_morning" ? broken() : undefined));
  const running = world.run();
  await vi.advanceTimersByTimeAsync(5000);
  await running;
  expect(world.calls.filter((step) => step === "send_morning")).toHaveLength(2);
  expect(world.queued).toHaveLength(1); // the owners' emails go on
  expect(morningLines).toEqual([{ event: "morning_email", result: "again", error: "500" }]);
});

test("without the secret, or without a key: no email, and one line", async () => {
  const world = supabase({});
  await world.run();
  wantMorning();
  vi.mocked(createSender).mockReturnValueOnce(undefined);
  await world.run();
  expect(world.calls).not.toContain("read_numbers");
  expect(morningLines).toEqual([
    { event: "morning_email", result: "no_address" },
    { event: "morning_email", result: "no_key" },
  ]);
});
