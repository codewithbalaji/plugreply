import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { answers, getSession, type Query } from "../test/fake-db";
import { LearningCard, useLearning } from "./Learning";
import { OwnerGate } from "./Owner";

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => path,
}));
let path = "/app";
const router = { replace: vi.fn() };
vi.mock("../lib/supabase", () => import("../test/fake-db"));

const now = new Date("2026-12-23T10:00:00Z");
const run = {
  status: "done",
  total: 50,
  done: 50,
  skipped: 0,
  failed: 0,
  left_out: 0,
  error: null as string | null,
  error_detail: null as string | null,
  updated_at: now.toISOString(),
  paused_until: null as string | null,
  finished_at: null as string | null,
};
const inMinutes = (minutes: number) => new Date(now.getTime() + minutes * 60_000).toISOString();
const jobs = vi.fn<(query: Query) => { data?: unknown; error?: unknown }>();
const sources = vi.fn<(query: Query) => { count: number }>();
const bots = vi.fn();
const post = vi.fn();
let known = 0;
const bot = {
  id: "bot-1",
  name: "A Help",
  store_name: "a.in",
  website_url: "https://a.in",
  confirmed_url: "https://a.in" as string | null,
};
const tick = () => fireEvent.click(screen.getByRole("checkbox", { name: /^This is my website/ }));
const newest = (job: Partial<typeof run>) => jobs.mockReturnValue({ data: [{ ...run, ...job }] });

function Screen() {
  return <LearningCard learning={useLearning()} />;
}
/** Lets answers arrive, and time pass. */
const pass = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));
async function open() {
  render(
    <OwnerGate>
      <Screen />
    </OwnerGate>,
  );
  await pass();
}
const press = async (name: string) => {
  fireEvent.click(screen.getByRole("button", { name }));
  await pass();
};
const title = () => screen.getByRole("heading").textContent;

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ now });
  known = 0;
  path = "/app";
  getSession.mockResolvedValue({ data: { session: { user: { email: "priya@example.com" } } } });
  bots.mockReturnValue({ data: [bot] });
  answers.bots = bots;
  answers.jobs = jobs.mockReturnValue({ data: [] });
  answers.sources = sources.mockImplementation(() => ({ count: known }));
  vi.stubGlobal(
    "fetch",
    post.mockImplementation(async () => Response.json({ jobId: "job-1" })),
  );
});
afterEach(() => {
  vi.useRealTimers();
});

test("it says one moment, then offers to learn a website that was never read", async () => {
  let answer = (_: { data: unknown }) => {};
  jobs.mockReturnValueOnce(new Promise((done) => (answer = done)) as never);
  await open();
  expect(screen.getByRole("status").textContent).toBe("One moment…");
  await act(async () => answer({ data: [] }));
  await pass();
  expect(title()).toBe("Learn your website");

  newest({ status: "queued", total: 0, done: 0 });
  await press("Start learning");
  expect(post.mock.calls[0]?.[0]).toBe("/api/bots/bot-1/learn");
  expect(post.mock.calls[0]?.[1].body).toBe("{}");
  expect(title()).toBe("Looking for the pages of your website");
  expect(screen.getByRole("progressbar").hasAttribute("value")).toBe(false);
});

test("it asks for this bot's newest run, and counts only its learned pages", async () => {
  await open();
  const { steps } = jobs.mock.calls[0]?.[0] ?? { steps: [] };
  expect(steps.slice(1)).toEqual([
    ["eq", "bot_id", "bot-1"],
    ["order", "created_at", { ascending: false }],
    ["limit", 1],
    ["abortSignal", expect.any(AbortSignal)],
  ]);
  expect(sources.mock.calls[0]?.[0].steps).toEqual([
    ["select", "id", { count: "exact", head: true }],
    ["eq", "bot_id", "bot-1"],
    ["eq", "type", "page"],
    ["eq", "status", "learned"],
    ["abortSignal", expect.any(AbortSignal)],
  ]);
});

test("setup has no link to the plans, because it leads out of setup", async () => {
  path = "/app/setup/reading";
  known = 50;
  newest({ left_out: 70 });
  await open();
  expect(screen.getByText(/70 pages were left out/)).toBeDefined();
  expect(screen.queryByRole("link", { name: "See plans" })).toBeNull();
});

test("Try again shows at once that it is trying", async () => {
  jobs.mockReturnValue({ error: {} });
  await open();
  jobs.mockReturnValue(new Promise(() => {}) as never);
  await press("Try again");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByText("One moment…")).toBeDefined();
});

test("when it can't load it says so, and keeps asking by itself", async () => {
  jobs.mockReturnValue({ error: {} });
  await open();
  expect(screen.getByRole("alert").textContent).toMatch(/Check your internet/);
  known = 3;
  newest({});
  await pass(3000);
  expect(title()).toBe("Your bot has learned 3 pages");
});

test("progress counts every page that is finished, and asking stops when the run ends", async () => {
  newest({ status: "running", done: 30, skipped: 3, failed: 1 });
  await open();
  expect(title()).toBe("Reading your website: 34 of 50 pages");
  const bar = screen.getByRole("progressbar") as HTMLProgressElement;
  expect([bar.value, bar.max]).toEqual([34, 50]);
  jobs.mockReturnValueOnce({ error: {} }); // no internet for a moment: the old numbers stay
  await pass(3000);
  expect(title()).toBe("Reading your website: 34 of 50 pages");

  known = 1;
  newest({ left_out: 70, skipped: 1, failed: 2 });
  await pass(3000);
  expect(title()).toBe("Your bot has learned 1 page");
  expect(screen.getByText(/70 pages were left out/)).toBeDefined();
  expect(screen.getByRole("link", { name: "See plans" })).toBeDefined();
  expect(screen.getByText("We didn't read 3 pages. The list of pages says why.")).toBeDefined();
  expect(bots).toHaveBeenCalledTimes(2); // the run gave the bot its real name
  const asked = jobs.mock.calls.length;
  await pass(60_000);
  expect(jobs).toHaveBeenCalledTimes(asked);
});

test.each([
  ["website_closed", "We couldn't open your website"],
  ["blocked", "Your website doesn't let us read it"],
  ["other_site", "Your address opens another website"],
  ["nothing_read", "We couldn't read any pages"],
  ["daily_limit", "We can't read more pages today"],
  ["timed_out", "Learning stopped early"],
  ["stopped", "Learning stopped early"],
  ["not_started", "Learning didn't start"],
  ["a_code_from_later", "Learning stopped early"],
])("a run that failed with %s says so in words, with a way forward", async (error, words) => {
  newest({ status: "failed", error });
  await open();
  expect(title()).toBe(words);
  expect(screen.getByRole("button", { name: "Try again" })).toBeDefined();
  expect(document.body.textContent).not.toMatch(/[a-z]_[a-z]/); // never the code itself
});

test.each([
  ["google_site", "Your address opens a Google Sites website"],
  ["free_wix", "Your address opens a free Wix website"],
])("where our chat button can't be put (%s), only another address helps", async (error, words) => {
  newest({ status: "failed", error });
  await open();
  expect(title()).toBe(words);
  expect(screen.getByRole("button", { name: "Change the address" })).toBeDefined();
  expect(screen.queryByRole("link", { name: "Add an answer" })).toBeNull();
});

test("a run that was quiet for more than 15 minutes counts as stopped", async () => {
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
  newest({ status: "running", done: 1, updated_at: ago(14) });
  await open();
  expect(title()).toMatch(/^Reading your website/);
  await pass(63_000);
  expect(title()).toBe("Learning stopped early");
});

test("a run that waits for the website says so, keeps its count and goes on by itself", async () => {
  newest({ status: "running", done: 12, paused_until: inMinutes(4) });
  await open();
  expect(title()).toBe("Reading your website: 12 of 50 pages");
  const at = new Date(inMinutes(4)).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
  });
  expect(document.body.textContent).toContain(`asked us to slow down. Next try at ${at}.`);
  await pass(4 * 60_000);
  expect(document.body.textContent).not.toMatch(/Next try/); // that time is over
  expect(screen.getByText(/asked us to slow down. We'll go on in a moment./)).toBeDefined();
  newest({ status: "running", done: 13 });
  await pass(3000);
  expect(title()).toBe("Reading your website: 13 of 50 pages");
  expect(screen.queryByText(/slow down/)).toBeNull();
});

test("a wait before the pages are found says so too, and isn't called stopped", async () => {
  const quiet = { updated_at: inMinutes(-16), paused_until: inMinutes(1) };
  newest({ status: "queued", total: 0, done: 0, ...quiet });
  await open();
  expect(title()).toBe("Looking for the pages of your website");
  expect(screen.getByText(/asked us to slow down/)).toBeDefined();
  await pass(17 * 60_000); // but a run that never comes back does stop
  expect(title()).toBe("Learning stopped early");
});

test("a website that refused us isn't called wrong, and Try again comes back after an hour", async () => {
  newest({ status: "failed", error: "refused", total: 0, done: 0, finished_at: inMinutes(-30) });
  await open();
  expect(title()).toBe("Your website didn't let us in");
  const from = new Date(inMinutes(30)).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
  });
  expect(from).toMatch(/^\d+:\d\d\s[ap]m$/);
  expect(document.body.textContent).toContain(`You can try again after ${from}.`);
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  expect(screen.getByRole("button", { name: "Change the address" })).toBeDefined();
  await pass(30 * 60_000);
  expect(document.body.textContent).toMatch(/You can try again now./);
  await press("Try again");
  expect(post).toHaveBeenCalledOnce();
});

test("a website that refused us halfway says what the bot knows, and what comes next", async () => {
  known = 12;
  newest({ status: "failed", error: "refused", done: 12, finished_at: inMinutes(-1) });
  await open();
  expect(title()).toBe("Your website didn't let us finish");
  const words = "Your bot knows the 12 pages it has read. Next time we start with the others.";
  expect(screen.getByText(words)).toBeDefined();
  expect(screen.queryByRole("button")).toBeNull(); // nothing would work yet
  await pass(60 * 60_000);
  expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Try again"]);
});

test("when a website can't be read, the owner can add an answer, here or where the answers are", async () => {
  const link = () => screen.queryByRole("link", { name: "Add an answer" });
  newest({ status: "failed", error: "refused", total: 0, done: 0, finished_at: inMinutes(-1) });
  await open();
  expect(link()?.getAttribute("href")).toBe("/app/bot/knows#add-answer");
  cleanup();
  newest({ status: "failed", error: "website_closed" });
  await open();
  expect(link()).not.toBeNull();
  cleanup();
  known = 50;
  newest({ status: "done" });
  await open();
  expect(link()).toBeNull();
});

test("refused before the first page, a bot keeps what it learned in an earlier run", async () => {
  known = 12;
  newest({ status: "failed", error: "refused", total: 0, done: 0, finished_at: inMinutes(-1) });
  await open();
  expect(title()).toBe("Your website didn't let us in");
  expect(screen.getByText("Your bot still knows the 12 pages it learned before.")).toBeDefined();
});

test("the address can change only while the bot knows no page", async () => {
  known = 12;
  newest({ status: "failed", error: "website_closed" });
  await open();
  expect(screen.getByText("Your bot still knows the 12 pages it learned before.")).toBeDefined();
  expect(screen.queryByRole("button", { name: "Change the address" })).toBeNull();
});

test("a bot with pages isn't told to change its address when the website moved", async () => {
  known = 12;
  newest({ status: "failed", error: "other_site", error_detail: "b.in" });
  await open();
  const words = document.body.textContent;
  expect(words).toMatch(/a.in opens b.in. We can't move your bot to a new address yet./);
  expect(words).toMatch(/still knows the 12 pages/);
  expect(words).not.toMatch(/change the address/i);
});

test("a website that doesn't let us in isn't called wrong", async () => {
  newest({ status: "failed", error: "website_closed" });
  await open();
  expect(screen.getByText(/If it's right, .* may not let us in/)).toBeDefined();
});

test("after removing every page the owner can change a wrong address", async () => {
  newest({ total: 1, done: 1 });
  await open();
  expect(title()).toBe("Your bot knows no pages");
  expect(screen.getByRole("button", { name: "Learn again" })).toBeDefined();
  await press("Change the address");
  expect(screen.getByLabelText("Website address")).toBeDefined();
});

test("changing the address starts from the website it opened, and explains a problem", async () => {
  newest({ status: "failed", error: "other_site", error_detail: "b.in" });
  await open();
  expect(screen.getByText(/https:..a.in opens b.in/)).toBeDefined();
  await press("Change the address");
  const field = screen.getByLabelText("Website address") as HTMLInputElement;
  expect(field.value).toBe("b.in");

  await press("Start learning");
  expect(screen.getByRole("alert").textContent).toMatch(/^Please tick the box first/);
  expect(post).not.toHaveBeenCalled();
  tick();
  expect(screen.queryByRole("alert")).toBeNull();

  const error = { code: "TOO_SOON", message: "Please try later." };
  post.mockResolvedValueOnce(Response.json({ error }, { status: 429 }));
  await press("Start learning");
  expect(screen.getByRole("alert").textContent).toBe("Please try later.");

  newest({ status: "queued", total: 0 });
  await press("Start learning");
  expect(post.mock.lastCall?.[1].body).toBe('{"website":"b.in","mayUse":true}');
  newest({ status: "failed", error: "website_closed" });
  await pass(3000);
  expect(screen.queryByLabelText("Website address")).toBeNull(); // the form doesn't come back
});

test("an address that was saved shows everywhere, also when its run is refused", async () => {
  newest({ status: "failed", error: "other_site", error_detail: "b.in" });
  await open();
  await press("Change the address");
  tick();
  const error = { code: "TOO_SOON", message: "Your address is saved." };
  post.mockResolvedValueOnce(Response.json({ error }, { status: 429 }));
  const moved = { ...bot, website_url: "https://b.in", confirmed_url: "https://b.in" };
  bots.mockReturnValue({ data: [moved] });
  newest({ status: "cancelled", error: "other_site", error_detail: "b.in" });
  await press("Start learning");
  expect(title()).toBe("Learn your website");
  expect(screen.getByText("Your bot will read the pages of https://b.in.")).toBeDefined();
  expect(screen.getByRole("alert").textContent).toBe(error.message);
  expect(document.body.textContent).not.toMatch(/opens/);
  expect(screen.queryByRole("checkbox")).toBeNull(); // the form is done
  await press("Change the address"); // mistyped again
  expect((screen.getByLabelText("Website address") as HTMLInputElement).value).toBe("");
});

test.each([
  ["Learn again", { status: "done" }, 2],
  ["Try again", { status: "failed", error: "website_closed" }, 0],
])(
  "a bot from before we asked is asked once, next to %s, and keeps what it knows",
  async (button, job, pages) => {
    bots.mockReturnValue({ data: [{ ...bot, confirmed_url: null }] });
    known = pages;
    newest(job);
    await open();
    const before = title();
    expect(screen.getByText("Website: https://a.in")).toBeDefined(); // what the box is about
    await press(button);
    expect(screen.getByRole("alert").textContent).toMatch(/^Please tick the box first/);
    expect(title()).toBe(before);
    expect(post).not.toHaveBeenCalled();
    tick();
    expect(screen.queryByRole("alert")).toBeNull();

    // The run is refused, but the owner's word is kept, so the question is gone.
    bots.mockReturnValue({ data: [bot] });
    const error = { code: "TOO_SOON", message: "Please try later." };
    post.mockResolvedValueOnce(Response.json({ error }, { status: 429 }));
    await press(button);
    expect(post.mock.calls[0]?.[1].body).toBe('{"mayUse":true,"address":"https://a.in"}');
    expect(screen.getByRole("alert").textContent).toBe("Please try later.");
    expect(screen.queryByRole("checkbox")).toBeNull();
    await press(button);
    expect(post.mock.lastCall?.[1].body).toBe("{}");
  },
);

test("a word for another address doesn't count: the bot is asked again before its first run", async () => {
  bots.mockReturnValue({ data: [{ ...bot, confirmed_url: "https://old.in" }] });
  await open();
  expect(String(bots.mock.calls[0]?.[0].steps[0])).toContain("confirmed_url");
  expect(title()).toBe("Learn your website");
  tick();
  bots.mockReturnValue({ data: [bot] });
  await press("Start learning");
  expect(post.mock.calls[0]?.[1].body).toBe('{"mayUse":true,"address":"https://a.in"}');
});

test("an owner who can't say yes for a mistyped address can change it before anything is read", async () => {
  bots.mockReturnValue({ data: [{ ...bot, confirmed_url: null }] });
  await open();
  expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual([
    "Start learning",
    "Change the address",
  ]);
  tick();
  await press("Change the address");
  const box = screen.getByRole("checkbox") as HTMLInputElement;
  expect(box.checked).toBe(false);
});

test("a tick for one address isn't kept when another tab moves the bot", async () => {
  bots.mockReturnValue({ data: [{ ...bot, confirmed_url: null }] });
  await open();
  tick();
  bots.mockReturnValue({ data: [{ ...bot, website_url: "https://b.in", confirmed_url: null }] });
  const error = { code: "NOT_CONFIRMED", message: "Please open this page again." };
  post.mockResolvedValueOnce(Response.json({ error }, { status: 403 }));
  await press("Start learning");
  expect(screen.getByText("Website: https://b.in")).toBeDefined();
  expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(false);
});

test("after a save that failed, another address needs a new tick, and the same one doesn't", async () => {
  newest({ status: "failed", error: "website_closed" });
  await open();
  await press("Change the address");
  const field = screen.getByLabelText("Website address");
  const type = (value: string) => fireEvent.change(field, { target: { value } });
  const box = () => screen.getByRole("checkbox") as HTMLInputElement;
  tick();
  type("mine.i");
  type("mine.in");
  expect(box().checked).toBe(true); // ticked first, typed later
  post.mockRejectedValueOnce(new TypeError("offline"));
  await press("Start learning");
  expect(box().checked).toBe(true);
  type("other.i");
  expect(box().checked).toBe(false);
  tick();
  type("other.in");
  expect(box().checked).toBe(true);
});

test("the question shows only where learning can start", async () => {
  bots.mockReturnValue({ data: [{ ...bot, confirmed_url: "https://old.in" }] }); // for another address
  newest({ status: "running" });
  await open();
  expect(screen.queryByRole("checkbox")).toBeNull();
  newest({ status: "failed", error: "refused", finished_at: inMinutes(-1) });
  await pass(3000);
  expect(screen.queryByRole("checkbox")).toBeNull(); // it can't start before the hour is over
  await press("Change the address");
  expect(screen.getAllByRole("checkbox")).toHaveLength(1); // the form asks
  await pass(60 * 60_000);
  expect(screen.getAllByRole("checkbox")).toHaveLength(1);
});

test("a second tap that is refused late leaves nothing behind", async () => {
  known = 2;
  newest({});
  await open();
  let show = (_: { data: unknown }) => {};
  jobs.mockReturnValueOnce(new Promise((done) => (show = done)) as never);
  await press("Learn again");
  let refuse = (_: Response) => {};
  post.mockReturnValueOnce(new Promise((done) => (refuse = done)));
  fireEvent.click(screen.getByRole("button", { name: "Learn again" }));
  newest({ status: "running" });
  await act(async () => show({ data: [{ ...run, status: "running" }] }));
  await pass();
  expect(title()).toMatch(/^Reading your website/);
  const error = { code: "JOB_RUNNING", message: "Your bot is still learning." };
  await act(async () => refuse(Response.json({ error }, { status: 409 })));
  await pass();
  expect(title()).toMatch(/^Reading your website/);
  newest({});
  await pass(3000);
  expect(title()).toBe("Your bot has learned 2 pages");
  expect(screen.queryByRole("alert")).toBeNull();
});

test("losing the internet when a run ends keeps the screen", async () => {
  newest({ status: "running" });
  await open();
  known = 5;
  newest({});
  bots.mockReturnValue({ error: {} });
  await pass(3000);
  expect(bots).toHaveBeenCalledTimes(2);
  expect(title()).toBe("Your bot has learned 5 pages");
});

test("a problem is shown, and is gone once a run is going", async () => {
  known = 2;
  newest({});
  await open();
  const refuse = (code: string, message: string) =>
    post.mockResolvedValueOnce(Response.json({ error: { code, message } }, { status: 409 }));
  refuse("TOO_SOON", "Please try later.");
  await press("Learn again");
  expect(screen.getByRole("alert").textContent).toBe("Please try later.");
  expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(false);

  // Another phone started a run: this press is refused, and shows that run instead.
  refuse("JOB_RUNNING", "Your bot is still learning.");
  newest({ status: "running" });
  await press("Learn again");
  expect(title()).toMatch(/^Reading your website/);
  newest({});
  await pass(3000);
  expect(title()).toBe("Your bot has learned 2 pages");
  expect(screen.queryByRole("alert")).toBeNull();
});
