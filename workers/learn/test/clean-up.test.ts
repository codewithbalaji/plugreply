import { afterEach, beforeEach, expect, test, vi } from "vitest";
import worker from "../src/index";
import config from "../wrangler.jsonc?raw";

// Through the Worker's own timer and the real Supabase client. Only the network is made up.
const night = new Date("2027-01-07T21:30:00Z");
const crons = [...config.matchAll(/"crons": \[(.*)\]/g)];
const fileKey = (n: number) => `pdf/account-a/${n}.pdf`;

type Step = "delete_chats" | "list_files" | "delete_files" | "forget_files";
const steps: Record<string, Step> = {
  "/rest/v1/rpc/purge_expired_history": "delete_chats",
  "/rest/v1/rpc/list_expired_files": "list_files",
  "/storage/v1/object/private-files": "delete_files",
  "/rest/v1/rpc/forget_expired_files": "forget_files",
};

/** A Supabase with this much to clean up. `trouble` answers in its place. */
function supabase(
  { chats = 0, files = 0 },
  trouble: (step: Step, call: number) => Response | Promise<Response> | undefined = () => undefined,
) {
  const world = {
    chats,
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
  return world;
}

const run = () => worker.scheduled();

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
  expect(crons.map((found) => found[1])).toEqual(['"30 21 * * *"']);
  expect(crons[0]?.index).toBeGreaterThan(config.indexOf('"env": {'));
  const inIndia = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    timeStyle: "short",
  });
  expect(inIndia.format(night)).toBe("03:00");
});

test("a normal night: the old chats go, then the files that are left over", async () => {
  const world = supabase({ chats: 250, files: 130 });
  await run();
  expect(world).toMatchObject({ chats: 0, stored: new Set(), listed: new Set() });
  expect(world.calls).toEqual([
    ...["delete_chats", "delete_chats", "delete_chats"],
    ...["list_files", "delete_files", "forget_files"],
    ...["list_files", "delete_files", "forget_files"],
    "list_files",
  ]);
  expect(lines).toEqual([{ event: "clean_up", chats: 250, files: 130, ms: 0 }]);
});

test("nothing to do: two questions and one line", async () => {
  const world = supabase({});
  await run();
  expect(world.calls).toEqual(["delete_chats", "list_files"]);
  expect(lines).toEqual([{ event: "clean_up", chats: 0, files: 0, ms: 0 }]);
});

test("more than one night's work: it stops under 50 calls, and the next night goes on", async () => {
  const world = supabase({ chats: 4300, files: 950 });
  await run();
  expect(world.chats).toBe(300);
  expect(world.stored.size).toBe(50);
  expect(world.calls.length).toBeLessThan(50);
  await run();
  expect(world).toMatchObject({ chats: 0, stored: new Set(), listed: new Set() });
  expect(lines).toEqual([
    { event: "clean_up", chats: 4000, files: 900, ms: 0 },
    { event: "clean_up", chats: 300, files: 50, ms: 0 },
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
])("$step fails at call $call: that half stops, the other doesn't", async (failure) => {
  const { step, call, done, left } = failure;
  const world = supabase({ chats: 250, files: 130 }, (now, nth) =>
    now === step && nth === call ? broken() : undefined,
  );
  await run();
  expect([world.chats, world.stored.size, world.listed.size]).toEqual(left);
  expect(world.calls.filter((now) => now === step)).toHaveLength(call); // not asked again tonight
  expect(lines).toEqual([
    {
      event: "clean_up_failed",
      step,
      name: step === "delete_files" ? "FileError" : "DbError",
      code: step === "delete_files" ? expect.any(String) : "57014",
    },
    { event: "clean_up", ...done, ms: 0 },
  ]);

  await run(); // the next night does the rest
  expect(world).toMatchObject({ chats: 0, stored: new Set(), listed: new Set() });
});

test("no internet at all: both halves say so, and the run still ends", async () => {
  supabase({ chats: 1, files: 1 }, () => Promise.reject(new TypeError("is broken")));
  await run();
  expect(lines).toMatchObject([
    { event: "clean_up_failed", step: "delete_chats", name: "DbError" },
    { event: "clean_up_failed", step: "list_files", name: "DbError" },
    { event: "clean_up", chats: 0, files: 0 },
  ]);
});

test.each(["delete_chats", "delete_files"] as const)(
  "%s never answers: after 10 seconds the run goes on without it",
  async (step) => {
    const world = supabase({ chats: 5, files: 5 }, (now) =>
      now === step ? new Promise<Response>(() => {}) : undefined,
    );
    const running = run();
    await vi.advanceTimersByTimeAsync(10_000);
    await running;
    expect(world.listed.size).toBe(step === "delete_files" ? 5 : 0); // not forgotten
    expect(lines).toMatchObject([
      { event: "clean_up_failed", step, name: "TooSlow" },
      { event: "clean_up", ms: 10_000 },
    ]);
  },
);

test("two runs at the same moment do no harm", async () => {
  const world = supabase({ chats: 450, files: 130 });
  await Promise.all([run(), run()]);
  expect(world).toMatchObject({ chats: 0, stored: new Set(), listed: new Set() });
  expect(lines).toHaveLength(2);
  const chats = (lines as { chats: number }[]).reduce((sum, line) => sum + line.chats, 0);
  expect(chats).toBe(450);
});
