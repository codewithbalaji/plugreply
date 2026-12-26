import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { OwnerGate } from "../../../../../components/Owner";
import { answers, getSession, type Query, settled, step, tell } from "../../../../../test/fake-db";
import TryYourBot from "./page";

const router = { replace: vi.fn() };
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/app/bot/try",
}));
vi.mock("../../../../../lib/supabase", () => import("../../../../../test/fake-db"));

const key = `pk_${"0a".repeat(18)}`;
const bot = {
  id: "bot-1",
  name: "A Help",
  store_name: "A",
  website_url: "https://a.in",
  public_key: key,
  confirmed_url: "https://a.in",
  look: { welcome: "Vanakkam!", color: "broken" },
  accounts: { plans: { show_powered_by: false, max_ai_a_day: 77 } },
};
let learned = 1;
/** The owner's own answer to the question that is corrected, and how many answers there are. */
let own: { id: string; faq_answer: string }[] = [];
let used = 0;
const send = vi.fn();
const sources = vi.fn<(query: Query) => { count: number; error?: unknown }>();
const jobs = vi.fn();

beforeAll(() => {
  // jsdom doesn't have these.
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close() {},
  });
  Element.prototype.scrollIntoView = () => {};
});
beforeEach(() => {
  vi.resetAllMocks();
  own = [];
  used = 0;
  answers.accounts = () => ({ data: { ...settled, plans: { max_faqs: 20 } } });
  vi.stubGlobal(
    "fetch",
    send.mockImplementation(async () => Response.json({})),
  );
  vi.useFakeTimers({ now: new Date("2026-12-24T11:00:00Z") });
  learned = 1;
  const user = { email: "priya@example.com" };
  getSession.mockResolvedValue({ data: { session: { user, access_token: "first" } } });
  answers.bots = (query) => ({ data: step(query, "single") ? bot : [bot] });
  answers.jobs = jobs.mockReturnValue({ data: [] });
  sources.mockImplementation(() => ({ count: learned }));
  answers.sources = (query) => {
    const asks = query.steps.filter(([name]) => name === "eq").map(([, column]) => column);
    if (asks.includes("faq_question")) return { data: own };
    return asks.includes("type") ? { count: used } : sources(query);
  };
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const pass = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));
async function open() {
  render(
    <OwnerGate>
      <TryYourBot />
    </OwnerGate>,
  );
  await pass();
}
const frame = () => screen.queryByTitle<HTMLIFrameElement>("Try your bot");
/** The chat window in the frame, and what we told it. */
function chatWindow() {
  const page = frame()?.contentWindow as Window;
  const told = vi.spyOn(page, "postMessage").mockImplementation(() => {});
  const say = async (type: string, from: { origin?: string; source?: Window } = {}, more = {}) => {
    const init = {
      data: { type, v: 1, ...more },
      origin: "https://chat.test",
      source: page,
      ...from,
    };
    window.dispatchEvent(new MessageEvent("message", init));
    await pass();
  };
  return { told, say };
}

test("the real chat window opens as a try-out, with the owner's sign-in and the bot's look", async () => {
  await open();
  expect(frame()?.getAttribute("src")).toBe(`https://chat.test/w/${key}?preview=1`);
  expect(screen.getByText("Opening your bot…")).toBeDefined();
  const { told, say } = chatWindow();
  await say("pr:hello");
  expect(told).toHaveBeenCalledTimes(1);
  expect(told.mock.lastCall).toEqual([
    {
      type: "pr:init",
      v: 1,
      pageUrl: `${location.origin}/`,
      open: false,
      fresh: false, // the owner can go on with it after a look at another screen
      accessToken: "first",
      config: {
        name: "A Help",
        storeName: "A",
        look: {
          color: "#0F766E",
          logoUrl: null,
          position: "right",
          buttonText: null,
          theme: "auto",
          design: "classic",
        },
        welcome: "Vanakkam!",
        suggestedQuestions: [
          "What do you offer?",
          "What are your prices?",
          "How can I contact you?",
        ],
        showPoweredBy: false,
      },
    },
    "https://chat.test", // never "*": another page in the frame can't read the sign-in
  ]);
  await say("pr:ready");
  expect(screen.queryByText("Opening your bot…")).toBeNull();
  await pass(60_000);
  expect(frame()).not.toBeNull();
});

test("what comes after ? or # in our own address stays with us", async () => {
  history.replaceState(null, "", "/app/bot/try?bot=1#here");
  await open();
  const { told, say } = chatWindow();
  await say("pr:hello");
  history.replaceState(null, "", "/");
  const pageUrl = `${location.origin}/app/bot/try`;
  expect(told.mock.lastCall?.[0]).toMatchObject({ pageUrl });
});

test("the owner knows that trying counts for the plan's answers in 24 hours", async () => {
  await open();
  expect(screen.getByText(/counts for the 77 answers your plan gives in 24 hours/)).toBeDefined();
});

test("only our chat window, in our frame, gets the owner's sign-in", async () => {
  await open();
  const { told, say } = chatWindow();
  await say("pr:hello", { origin: "https://evil.example" });
  await say("pr:hello", { origin: "https://chat.test.evil.example" });
  await say("pr:hello", { source: window });
  await say("pr:ready", { origin: "https://evil.example" });
  await say("something else");
  expect(told).not.toHaveBeenCalled();
  expect(screen.getByText("Opening your bot…")).toBeDefined();
});

test("a new sign-in goes to the window, so a long try-out goes on", async () => {
  await open();
  const { told, say } = chatWindow();
  await say("pr:hello");
  tell("SIGNED_IN", { access_token: "same" });
  tell("TOKEN_REFRESHED", { access_token: "second" });
  await pass();
  expect(told).toHaveBeenCalledTimes(2);
  expect(told.mock.lastCall).toMatchObject([
    { type: "pr:init", accessToken: "second" },
    "https://chat.test",
  ]);
});

test("when the chat doesn't open, the owner is told and can try again", async () => {
  await open();
  const { say } = chatWindow();
  await say("pr:hello"); // and then nothing
  await pass(15_000);
  expect(screen.getByRole("alert").textContent).toMatch(/^The chat didn't open/);
  expect(frame()).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await chatWindow().say("pr:ready");
  await pass(60_000);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(frame()).not.toBeNull();
});

test("a bot that knows nothing says so, with the next step, and opens by itself once it knows something", async () => {
  learned = 0;
  await open();
  expect(screen.getByText(/hasn't learned anything yet/)).toBeDefined();
  expect(screen.getByRole("button", { name: "Start learning" })).toBeDefined();
  expect(frame()).toBeNull();
  // Any kind counts, also an answer or a PDF.
  const asked = sources.mock.calls.map(([query]) => query.steps);
  expect(asked).toContainEqual([
    ["select", "id", { count: "exact", head: true }],
    ["eq", "bot_id", "bot-1"],
    ["eq", "status", "learned"],
    ["abortSignal", expect.anything()],
  ]);
  learned = 1;
  await pass(5000);
  expect(frame()).not.toBeNull();
  expect(screen.queryByText(/hasn't learned anything yet/)).toBeNull();
});

test("while the bot is still learning it can be tried, and the owner knows that it isn't done", async () => {
  const job = { status: "running", total: 40, done: 1, skipped: 0, failed: 0, error: null };
  jobs.mockReturnValue({ data: [{ ...job, updated_at: "2026-12-24T11:00:00Z" }] });
  await open();
  expect(frame()).not.toBeNull();
  expect(screen.getByText(/still learning/)).toBeDefined();
});

test("when it can't load, the owner can try again", async () => {
  sources.mockReturnValue({ count: 0, error: {} });
  await open();
  expect(screen.getByRole("alert").textContent).toMatch(/^We couldn't load this/);
  sources.mockImplementation(() => ({ count: learned }));
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await pass();
  expect(frame()).not.toBeNull();
});

const five = [
  "What do you offer?",
  "What are your prices?",
  "How can I contact you?",
  "Are you open on Sunday?",
  "Do you give a guarantee?",
];
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });
/** The chat is there. `news` is what its window tells us. */
async function ready() {
  await open();
  const { told, say } = chatWindow();
  await say("pr:hello");
  await say("pr:ready");
  const news = (busy: boolean, question: unknown = null, from = {}) =>
    say("pr:chat", from, { busy, question });
  await news(false);
  told.mockClear();
  return { told, news };
}
const correct = /^Correct this answer/;
async function press(name: string | RegExp) {
  fireEvent.click(button(name));
  await pass();
}
const field = (name: string) => screen.getByRole<HTMLInputElement>("textbox", { name });

test("five questions wait for the chat, and a tapped one goes to our chat address only", async () => {
  await open();
  expect(five.map((text) => button(text).disabled)).toEqual(Array(5).fill(true));
  const { told, say } = chatWindow();
  await say("pr:hello");
  await say("pr:ready");
  await say("pr:chat", { origin: "https://evil.example" }, { busy: false, question: null });
  await say("pr:chat", { source: window }, { busy: false, question: null });
  expect(button("What do you offer?").disabled).toBe(true);
  await say("pr:chat", {}, { busy: false, question: null });
  told.mockClear();
  await press("Do you give a guarantee?");
  expect(told.mock.calls).toEqual([
    [{ type: "pr:ask", v: 1, text: "Do you give a guarantee?", fresh: false }, "https://chat.test"],
  ]);
  expect(document.activeElement).toBe(frame()); // the answer comes there
  await say("pr:chat", {}, { busy: true, question: null });
  expect(five.map((text) => button(text).disabled)).toEqual(Array(5).fill(true));
  await say("pr:chat", {}, { busy: false, question: "Do you give a guarantee?" });
  await press("Do you give a guarantee?"); // the same one once more
  expect(told).toHaveBeenCalledTimes(2);
});

test("the owner corrects the last answer and asks again, in a new chat", async () => {
  const { told, news } = await ready();
  expect(screen.queryByRole("button", { name: correct })).toBeNull(); // nothing to correct yet
  await news(false, "<b>Guarantee</b>?\nCall 98765 43210");
  await press(correct);
  expect(screen.getByRole("dialog", { name: "Add an answer" })).toBeDefined();
  expect(field("Question").value).toBe("<b>Guarantee</b>? Call");
  expect(document.querySelector("b")).toBeNull();
  fireEvent.change(field("Answer"), { target: { value: "One year." } });
  await press("Not now");
  await press(correct);
  expect(field("Answer").value).toBe("One year."); // still there
  await press("Save answer");
  const [path, init] = send.mock.calls[0] ?? [];
  expect(path).toBe("/api/bots/bot-1/faqs");
  expect(JSON.parse(init.body)).toMatchObject({ answer: "One year." });
  expect(document.activeElement?.textContent).toMatch(
    /^Saved\. Your bot learns it within a minute/,
  );
  expect(document.body.textContent).not.toMatch(/your answer first/i); // nobody can promise that
  await press("Ask again");
  expect(told.mock.lastCall?.[0]).toEqual({
    type: "pr:ask",
    v: 1,
    text: "<b>Guarantee</b>?\nCall 98765 43210",
    fresh: true,
  });
  await news(true);
  await news(false, "<b>Guarantee</b>?\nCall 98765 43210");
  expect(button(correct)).toBeDefined(); // the new answer can be wrong too
});

test("an answer that the owner typed before is changed, also on a full plan, so there are never two", async () => {
  own = [{ id: "11111111-1111-4111-8111-111111111111", faq_answer: "Two years." }];
  used = 20;
  const { news } = await ready();
  await news(false, "Do you give a guarantee?");
  await press(correct);
  const box = within(screen.getByRole("dialog", { name: "Change this answer" }));
  expect(box.getByRole<HTMLInputElement>("textbox", { name: "Answer" }).value).toBe("Two years.");
  await press("Save answer");
  expect(JSON.parse(send.mock.calls[0]?.[1].body).sourceId).toBe(own[0]?.id);
});

test("a full plan says so, with the way out, before anyone types", async () => {
  used = 20;
  const { news } = await ready();
  await news(false, "Do you give a guarantee?");
  await press(correct);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("alert").textContent).toMatch(/^Your plan is full/);
  expect(screen.getByRole("link", { name: "See plans" })).toBeDefined();
});

test("without internet the owner is told, and can press again", async () => {
  const { news } = await ready();
  await news(false, "Do you give a guarantee?");
  const works = answers.accounts;
  answers.accounts = () => ({ error: {} });
  await press(correct);
  expect(screen.getByRole("alert").textContent).toMatch(/^That didn't work/);
  if (works) answers.accounts = works;
  await press(correct);
  expect(screen.getByRole("dialog")).toBeDefined();
});

test("a greeting, or something that isn't text, has nothing to correct", async () => {
  const { news } = await ready();
  await news(false, "Hi there");
  expect(screen.queryByRole("button", { name: correct })).toBeNull();
  await news(false, { evil: 1 });
  expect(screen.queryByRole("button", { name: correct })).toBeNull();
});
