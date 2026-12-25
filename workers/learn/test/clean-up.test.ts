import { afterEach, beforeEach, expect, test, vi } from "vitest";
import worker from "../src/index";
import { createSender } from "../src/send-email";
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
  | "list_emails"
  | "queue";
const steps: Record<string, Step> = {
  "/rest/v1/rpc/end_expired_plans": "end_plans",
  "/rest/v1/rpc/purge_expired_history": "delete_chats",
  "/rest/v1/rpc/list_expired_files": "list_files",
  "/storage/v1/object/private-files": "delete_files",
  "/rest/v1/rpc/forget_expired_files": "forget_files",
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
    stored: new Set(Array.from({ length: files }, (_, n) => fileKey(n))),
    listed: new Set(Array.from({ length: files }, (_, n) => fileKey(n))),
    calls: [] as Step[],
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
beforeEach(() => {
  vi.useFakeTimers({ now: night });
  lines.length = 0;
  for (const level of ["log", "warn", "error"] as const) {
    vi.spyOn(console, level).mockImplementation((line) => void lines.push(line));
  }
});
afterEach(() => {
  // Whatever happened, no line names a file, an account or Supabase's own words.
  expect(JSON.stringify(lines)).not.toMatch(/pdf\/|account-a|is broken/);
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
  const world = supabase({ plans: 12, chats: 4300, files: 850 });
  await world.run();
  expect(world.chats).toBe(300);
  expect(world.stored.size).toBe(50);
  expect(world.calls).toHaveLength(47); // everything it can ever ask: Cloudflare allows 50
  expect(world.queued).toHaveLength(10);
  await world.run();
  expect(world).toMatchObject({ chats: 0, stored: new Set(), listed: new Set() });
  expect(lines).toEqual([
    { event: "clean_up", ended: 12, overdue: 2, chats: 4000, files: 800, ms: 0 },
    { event: "clean_up", ended: 0, overdue: 2, chats: 300, files: 50, ms: 0 },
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
