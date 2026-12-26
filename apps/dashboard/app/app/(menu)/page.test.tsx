import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { OwnerGate } from "../../../components/Owner";
import { answers, getSession, type Query, step } from "../../../test/fake-db";
import { weekStart } from "./home";
import Home from "./page";

const router = { replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/app" }));
vi.mock("../../../lib/supabase", () => import("../../../test/fake-db"));

const attack = "<img src=x onerror=alert(1)>";
const bot = {
  id: "bot-1",
  name: "Kaveri Help",
  store_name: "Kaveri Prints",
  website_url: "https://a.in",
  confirmed_url: "https://a.in",
};
const done = {
  status: "done",
  error: null as string | null,
  left_out: 0,
  updated_at: "2026-12-24T10:00:00Z",
};
/** What the database knows. A test changes it. */
let start: {
  last_seen_at: string | null;
  rules: object;
  sources: { id: string }[];
  conversations: { visitor_message_count: number }[];
};
let job: object | undefined;
let pages: number;
let week: { chats: number; enquiries: number; unanswered: number; aiFailed: number };
let asked: { id: number; role: string; content: string; question_id: number | null }[];
let answered: string[];
let broken: string[];
let hidden = false;
const queries: Query[] = [];
const fetched = vi.fn();

beforeAll(() => {
  // jsdom doesn't have these two.
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close() {},
  });
});
beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ now: new Date("2026-12-24T11:00:00Z") });
  vi.stubGlobal(
    "fetch",
    fetched.mockImplementation(async () => Response.json({})),
  );
  hidden = false;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  getSession.mockResolvedValue({ data: { session: { user: { email: "priya@example.com" } } } });
  start = { last_seen_at: null, rules: {}, sources: [{ id: "s1" }], conversations: [] };
  job = done;
  pages = 40;
  week = { chats: 0, enquiries: 0, unanswered: 0, aiFailed: 0 };
  asked = [];
  answered = [];
  broken = [];
  queries.length = 0;
  const reply = (table: string, answer: (query: Query) => object) => {
    answers[table] = (query) => {
      queries.push(query);
      return broken.includes(table) ? { error: {} } : answer(query);
    };
  };
  reply("jobs", () => ({ data: job ? [job] : [] }));
  reply("sources", (query) =>
    step(query, "limit")
      ? { data: answered.map((faq_question) => ({ faq_question })) }
      : { count: pages },
  );
  reply("conversations", (query) =>
    step(query, "gt")
      ? { data: asked.length ? [{ id: "c1", messages: asked }] : [], count: week.unanswered }
      : { count: week.chats },
  );
  reply("leads", () => ({ count: week.enquiries }));
  reply("messages", () => ({ count: week.aiFailed }));
  // The owner's own row loads first, without "single".
  answers.bots = (query) => {
    if (!step(query, "single")) return { data: [bot] };
    queries.push(query);
    return broken.includes("bots") ? { error: {} } : { data: { ...start } };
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
      <Home />
    </OwnerGate>,
  );
  await pass();
}
const live = () => {
  start.last_seen_at = "2026-12-24T10:59:00Z";
};
const contact = { whatsappNumber: "+919876543210" };
const heading = (name: string) => screen.queryByRole("heading", { name });
const steps = () => {
  const list = heading("First steps")?.parentElement;
  return list && within(list).getAllByRole("link");
};
const words = () => steps()?.map((link) => link.textContent);
/** The buttons and links that are filled with colour. There is one at most. */
const filled = () => [...document.querySelectorAll(".bg-action")].map((part) => part.textContent);
const button = (name: string) => screen.queryByRole("button", { name });
const link = (name: string | RegExp) => screen.queryByRole("link", { name });
const press = async (name: string) => {
  fireEvent.click(screen.getByRole("button", { name }));
  await pass();
};
const about = (table: string, has = "select") =>
  queries.filter((query) => query.table === table && step(query, has));

test("a new bot has its first steps, and each leads to its screen", async () => {
  await open();
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Kaveri Prints");
  expect(words()).toEqual([
    "Done: 40 pages learned",
    "Ask it 5 questions",
    "Add your WhatsApp or email",
    "Add it to your website",
  ]);
  expect(steps()?.map((link) => link.getAttribute("href"))).toEqual([
    "/app/bot/knows",
    "/app/bot/try",
    "/app/bot/rules",
    "/app/bot/install",
  ]);
  expect(filled()).toEqual([]);
  expect(screen.queryByText("Live")).toBeNull();
  expect(heading("Last 7 days")).toBeNull();
  expect(about("leads")).toEqual([]); // nothing to count yet
});

test.each([
  [[], "Ask it 5 questions"],
  [[1, 3], "Ask it 5 questions4 of 5 so far"],
  [[1, 3, 1], "Done: Ask it 5 questions"],
  [[30], "Done: Ask it 5 questions"],
])("try-outs with %j questions: %s", async (counts, step) => {
  start.conversations = counts.map((visitor_message_count) => ({ visitor_message_count }));
  await open();
  expect(words()?.[1]).toBe(step);
});

test("the questions are counted in the owner's own try-outs with this bot", async () => {
  await open();
  const [query] = about("bots");
  expect(query?.steps).toContainEqual(["eq", "id", "bot-1"]);
  expect(query?.steps).toContainEqual(["eq", "conversations.is_preview", true]);
  expect(query?.steps).toContainEqual(["eq", "sources.status", "learned"]);
});

test.each([
  [{}, false],
  [{ whatsappNumber: "12" }, false],
  [contact, true],
  [{ contactEmail: "hello@a.in" }, true],
])("with the contact %j that step is done: %s", async (rules, isDone) => {
  start.rules = rules;
  await open();
  expect(words()?.[2]).toBe(`${isDone ? "Done: " : ""}Add your WhatsApp or email`);
});

test("pages that didn't fit the plan are named at the step", async () => {
  job = { ...done, left_out: 12 };
  pages = 1;
  await open();
  expect(words()?.[0]).toBe("Done: 1 page learned12 left out, because your plan is full");
});

test("while the bot learns, its card is on top and nothing is ticked too early", async () => {
  const updated_at = new Date().toISOString();
  job = { status: "running", total: 40, done: 12, skipped: 0, failed: 0, updated_at };
  pages = 12;
  await open();
  const card = heading("Reading your website: 12 of 40 pages");
  const list = heading("First steps");
  expect(card?.compareDocumentPosition(list as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(words()?.[0]).toBe("Learn your website");
  job = done;
  pages = 40;
  await pass(3000);
  expect(words()?.[0]).toBe("Done: 40 pages learned");
  expect(heading("Reading your website: 12 of 40 pages")).toBeNull();
});

test("a bot that never learned has one filled button, on top of the steps", async () => {
  job = undefined;
  pages = 0;
  start.sources = [];
  await open();
  expect(heading("Learn your website")).not.toBeNull();
  expect(words()?.[0]).toBe("Learn your website");
  expect(filled()).toEqual(["Start learning"]);
});

test("a website that didn't open keeps its card, and what the owner added counts", async () => {
  job = { ...done, status: "failed", error: "website_closed" };
  pages = 0;
  await open();
  expect(heading("We couldn't open your website")).not.toBeNull();
  expect(words()?.[0]).toBe("Done: It has learned what you added");
  expect(filled()).toEqual(["Try again"]);
});

test("where our button can't work, Home asks for no steps", async () => {
  job = { ...done, status: "failed", error: "google_site" };
  await open();
  expect(screen.getByText(/doesn't work on websites made with Google Sites/)).toBeDefined();
  expect(heading("First steps")).toBeNull();
});

test("Home changes to Live by itself, and then stops asking for that", async () => {
  await open();
  live();
  await pass(5000);
  expect(screen.getByText("Live").closest("[role=status]")).not.toBeNull();
  expect(heading("First steps")).toBeNull();
  expect(heading("Last 7 days")).not.toBeNull();
  const times = about("bots").length;
  await pass(60_000);
  expect(about("bots")).toHaveLength(times);
});

test("the last 7 days, as numbers that lead to the lists", async () => {
  live();
  start.rules = contact;
  week = { chats: 1200, enquiries: 1, unanswered: 2, aiFailed: 0 };
  await open();
  const to = (name: string) => link(name)?.getAttribute("href");
  expect(to("1,200 chats")).toBe("/app/chats");
  expect(to("1 enquiry")).toBe("/app/leads");
  expect(to("2 couldn't answer")).toBe("/app/chats?show=unanswered");
  expect(screen.queryByText(/Our AI/)).toBeNull();
  expect(link(/^Add your WhatsApp or email/)).toBeNull();
  expect(filled()).toEqual([]);
});

test("the numbers leave out try-outs, are of this bot, and begin at midnight in India", async () => {
  live();
  await open();
  const since = "2026-12-17T18:30:00.000Z"; // 18 Dec, 0:00 in India. It is the 24th there
  const [chats, unanswered] = about("conversations");
  for (const query of [chats, unanswered]) {
    expect(query?.steps).toContainEqual(["eq", "bot_id", "bot-1"]);
    expect(query?.steps).toContainEqual(["eq", "is_preview", false]);
    expect(query?.steps).toContainEqual(["gte", "last_message_at", since]);
  }
  expect(unanswered?.steps).toContainEqual(["gt", "unanswered_count", 0]);
  // As in the list of chats: one that somebody only opened isn't there, one with only an enquiry is.
  expect(chats?.steps).toContainEqual(["or", "visitor_message_count.gt.0,leads.not.is.null"]);
  expect(chats?.steps).toContainEqual(["limit", 1]); // only the count is read
  const [enquiries] = about("leads");
  expect(enquiries?.steps).toContainEqual(["eq", "bot_id", "bot-1"]);
  expect(enquiries?.steps).toContainEqual(["gte", "created_at", since]);
  const [aiFailed] = about("messages");
  expect(aiFailed?.steps).toContainEqual(["eq", "bot_id", "bot-1"]);
  expect(aiFailed?.steps).toContainEqual(["eq", "conversations.is_preview", false]);
  expect(aiFailed?.steps).toContainEqual(["eq", "outcome", "ai_unavailable"]);
  expect(aiFailed?.steps).toContainEqual(["gte", "created_at", "2026-12-23T11:00:00.000Z"]);
});

test.each([
  ["2026-12-24T18:29:59Z", "2026-12-17T18:30:00.000Z"], // the last second of the 24th in India
  ["2026-12-24T18:30:00Z", "2026-12-18T18:30:00.000Z"], // the 25th begins
  ["2027-01-03T00:00:00Z", "2026-12-27T18:30:00.000Z"],
])("at %s the last 7 days began at %s", (now, since) => {
  expect(weekStart(Date.parse(now))).toBe(since);
});

test("a live bot without chats says so kindly", async () => {
  live();
  start.rules = contact;
  await open();
  expect(screen.getByText("No chats in the last 7 days.")).toBeDefined();
  expect(screen.getByText(/When a visitor asks something, you see it here/)).toBeDefined();
  expect(link("0 chats")).toBeNull();
});

test.each([
  [1, contact, /couldn't answer 1 question in the last 24 hours. Visitors see your contact/],
  [4, contact, /couldn't answer 4 questions in the last 24 hours. Visitors see your contact/],
  [4, {}, /couldn't answer 4 questions.*Add your WhatsApp number, so they can reach you/],
])("when the AI failed %i times, with the contact %j", async (aiFailed, rules, text) => {
  live();
  start.rules = rules;
  week.aiFailed = aiFailed;
  await open();
  expect(screen.getByText(text)).toBeDefined();
});

test("a live bot without a contact is reminded of it", async () => {
  live();
  await open();
  expect(link(/^Add your WhatsApp or email/)?.getAttribute("href")).toBe("/app/bot/rules");
});

const question = (id: number, content: string) => [
  { id, role: "visitor", content, question_id: null },
  { id: id + 1, role: "bot", content: "I'm not sure about that.", question_id: id },
];

test("the newest question it couldn't answer shows as text, without numbers", async () => {
  live();
  week = { ...week, chats: 1, unanswered: 1 };
  asked = [...question(1, "Older?"), ...question(3, `${attack} Call me on 98765 43210`)];
  await open();
  expect(screen.getByText(`"${attack} Call me on"`)).toBeDefined();
  expect(document.querySelector("img")).toBeNull();
  expect(screen.queryByText(/Older/)).toBeNull();
});

test("a question that has its answer by now is left out", async () => {
  live();
  week = { ...week, chats: 1, unanswered: 1 };
  asked = [...question(1, "Do you print on cloth?"), ...question(3, "Open on Sunday?")];
  answered = ["open on sunday? "];
  await open();
  expect(screen.getByText('"Do you print on cloth?"')).toBeDefined();
  expect(screen.queryByText(/Sunday/)).toBeNull();
});

test("the owner answers it here. What was typed stays, also when a new question comes", async () => {
  live();
  week = { ...week, chats: 1, unanswered: 1 };
  asked = question(1, "Do you print on cloth?");
  await open();
  await press("Add an answer");
  const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
  expect(field("Question").value).toBe("Do you print on cloth?");
  fireEvent.change(field("Answer"), { target: { value: "Yes, on cotton." } });
  asked = question(3, "Something newer?");
  fireEvent(document, new Event("visibilitychange"));
  await pass();
  expect(field("Answer").value).toBe("Yes, on cotton.");
  await press("Not now");
  await press("Add an answer");
  expect(field("Answer").value).toBe("Yes, on cotton.");
  await press("Save answer");
  expect(fetched.mock.lastCall?.[0]).toBe("/api/bots/bot-1/faqs");
  expect(JSON.parse(fetched.mock.lastCall?.[1].body)).toMatchObject({
    question: "Do you print on cloth?",
    answer: "Yes, on cotton.",
  });
  const saved = screen.getByText("Saved. Your bot will use this answer within a minute.");
  expect(document.activeElement).toBe(saved);
  expect(button("Add an answer")).toBeNull();
});

test("back at this tab the numbers are new, and a hidden tab doesn't ask", async () => {
  live();
  week.chats = 1;
  await open();
  week.chats = 2;
  hidden = true;
  fireEvent(document, new Event("visibilitychange"));
  await pass();
  expect(link("1 chat")).not.toBeNull();
  hidden = false;
  fireEvent(document, new Event("visibilitychange"));
  await pass();
  expect(link("2 chats")).not.toBeNull();
});

test.each(["conversations", "leads", "messages", "sources"])(
  "when %s don't load, no number is made up, and it can be tried again",
  async (table) => {
    live();
    week.chats = 3;
    broken = [table];
    await open();
    if (table === "sources")
      broken = []; // the card about learning needs it too, and shows its own
    else {
      expect(screen.getByRole("alert").textContent).toMatch(/^We couldn't load this/);
      expect(link("3 chats")).toBeNull();
      expect(filled()).toEqual([]);
      broken = [];
      await press("Try again");
    }
    await pass(5000);
    expect(link("3 chats")).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  },
);

test("without internet there is one message, not two", async () => {
  broken = ["bots", "jobs", "sources"];
  await open();
  expect(screen.getAllByRole("alert")).toHaveLength(1);
  expect(filled()).toEqual(["Try again"]);
  broken = [];
  await pass(5000);
  expect(words()?.[0]).toBe("Done: 40 pages learned");
});
