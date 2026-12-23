import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { OwnerGate } from "../../../../../components/Owner";
import { answers, getSession, type Query, step } from "../../../../../test/fake-db";
import Knows from "./page";

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/app/bot/knows",
}));
const router = { replace: vi.fn() };
vi.mock("../../../../../lib/supabase", () => import("../../../../../test/fake-db"));

const now = new Date("2026-12-23T10:00:00Z");
const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000).toISOString();
const row = (id: string, more: Partial<Record<string, string | null>> = {}) => ({
  id,
  faq_question: `Question ${id}`,
  faq_answer: `Answer ${id}`,
  status: "learned",
  status_reason: null as string | null,
  updated_at: ago(600),
  ...more,
});
let rows: ReturnType<typeof row>[];
let max: number;
const list = vi.fn<(query: Query) => object>();
const used = vi.fn<(query: Query) => object>();
const send = vi.fn();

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
  vi.useFakeTimers({ now });
  rows = [];
  max = 50;
  getSession.mockResolvedValue({ data: { session: { user: { email: "priya@example.com" } } } });
  const bot = { id: "bot-1", name: "A Help", store_name: "a.in", website_url: "https://a.in" };
  answers.bots = () => ({ data: [bot] });
  answers.jobs = () => ({ data: [] });
  answers.accounts = () => ({ data: { plans: { max_pages: 50, max_faqs: max } } });
  const isAnswers = (query: Query) =>
    query.steps.some((s) => s[0] === "eq" && s[1] === "type" && s[2] === "faq");
  answers.sources = (query) => {
    if (!isAnswers(query)) return { data: [], count: 0 };
    return step(query, "range") ? list(query) : used(query);
  };
  list.mockImplementation((query) => {
    const [from, to] = step(query, "range") as [number, number];
    return { data: rows.slice(from, to + 1), count: rows.length };
  });
  used.mockImplementation(() => ({ count: rows.length }));
  vi.stubGlobal(
    "fetch",
    send.mockImplementation(async () => Response.json({ sourceId: "1" })),
  );
});
afterEach(() => {
  vi.useRealTimers();
  history.replaceState(null, "", "/");
});

/** Lets answers arrive, and time pass. */
const pass = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const press = async (name: string) => {
  fireEvent.click(button(name));
  await pass();
};
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: label }), { target: { value } });
const typed = (label: string) =>
  (screen.getByRole("textbox", { name: label }) as HTMLInputElement).value;
async function open(tab = true) {
  render(
    <OwnerGate>
      <Knows />
    </OwnerGate>,
  );
  await pass();
  if (tab) fireEvent.click(screen.getByRole("tab", { name: "Answers" }));
  await pass();
}
const sent = (call = 0) => {
  const [path, init] = send.mock.calls[call] ?? [];
  return [init.method, path, init.body && JSON.parse(init.body)];
};

test("with no answers yet it says what to do", async () => {
  await open();
  expect(screen.getByText("No answers yet")).toBeDefined();
  await press("Add an answer");
  expect(screen.getByRole("dialog", { name: "Add an answer" })).toBeDefined();
});

test("each answer has its state in plain words, and what the owner typed stays text", async () => {
  const attack = "<img src=x onerror=alert(1)>";
  rows = [
    row("1", { faq_question: attack }),
    row("2", { status: "pending", updated_at: ago(5) }),
    row("3", { status: "pending", updated_at: ago(121) }),
    row("4", { status: "failed", status_reason: "daily_limit" }),
    row("5", { status_reason: "stopped" }),
  ];
  await open();
  expect(document.querySelector("img")).toBeNull();
  const shown = within(screen.getByRole("list")).getAllByRole("listitem");
  expect(shown.map((item) => item.textContent)).toEqual([
    `${attack}Answer 1Learned`,
    "Question 2Answer 2WaitingYour bot will use this within a minute.",
    "Question 3Answer 3WaitingThis is taking longer than it should.Try again",
    "Question 4Answer 4Not learnedYour bot can't learn more today. Please try again tomorrow.Try again",
    "Question 5Answer 5Not updatedYour bot still uses the old answer. Something went wrong. Please try again.Try again",
  ]);
  expect(screen.getByText("5 of the 50 answers in your plan")).toBeDefined();
  expect(list.mock.calls[0]?.[0].steps.slice(1)).toEqual([
    ["eq", "bot_id", "bot-1"],
    ["eq", "type", "faq"],
    ["order", "created_at", { ascending: false }],
    ["order", "id"],
    ["range", 0, 49],
  ]);
  // The plan's count is over all the owner's bots, and every state, as in save_faq.
  expect(used.mock.calls[0]?.[0].steps.slice(1)).toEqual([["eq", "type", "faq"]]);
});

test("a new answer is saved, waits, and is learned without a tap", async () => {
  rows = [row("1")];
  await open();
  await press("Add an answer");
  type("Question", " Do you deliver? ");
  type("Answer", "Yes.\nEvery day.");
  send.mockImplementation(async () => {
    rows = [
      row("2", { faq_question: "Do you deliver?", status: "pending", updated_at: ago(0) }),
      row("1"),
    ];
    return Response.json({ sourceId: "2" });
  });
  await press("Save answer");
  expect(sent()).toEqual([
    "POST",
    "/api/bots/bot-1/faqs",
    { question: "Do you deliver?", answer: "Yes.\nEvery day." },
  ]);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByText("Your bot will use this within a minute.")).toBeDefined();

  rows = rows.map((r) => ({ ...r, status: "learned" }));
  await pass(3000);
  expect(screen.queryByText("Waiting")).toBeNull();
  const loads = list.mock.calls.length;
  await pass(30_000);
  expect(list).toHaveBeenCalledTimes(loads); // nothing waits, so it stops asking
});

test("a message that got lost ends in Try again, which sends the same text", async () => {
  rows = [row("1", { status: "pending", updated_at: ago(0) })];
  await open();
  expect(screen.queryByRole("button", { name: /^Try again/ })).toBeNull();
  await pass(123_000);
  const loads = list.mock.calls.length;
  await pass(30_000);
  expect(list).toHaveBeenCalledTimes(loads);
  send.mockResolvedValueOnce(
    Response.json({ error: { code: "INTERNAL", message: "It broke." } }, { status: 500 }),
  );
  await press("Try again: Question 1");
  expect(screen.getByRole("alert").textContent).toBe("It broke.");
  await press("Try again: Question 1");
  expect(sent(1)).toEqual([
    "POST",
    "/api/bots/bot-1/faqs",
    { sourceId: "1", question: "Question 1", answer: "Answer 1" },
  ]);
  expect(screen.queryByRole("alert")).toBeNull();
});

test("what was typed stays when saving fails, and the box can't close while it saves", async () => {
  await open();
  await press("Add an answer");
  await press("Save answer");
  expect(screen.getAllByRole("alert").map((a) => a.textContent)).toEqual([
    "Type a question.",
    "Type an answer.",
  ]);
  expect(send).not.toHaveBeenCalled();
  type("Question", "Q");
  type("Answer", "A");
  let fail = () => {};
  send.mockReturnValueOnce(
    new Promise((_, no) => {
      fail = () => no(new TypeError("offline"));
    }),
  );
  await press("Save answer");
  expect(button("Saving…").disabled).toBe(true);
  fireEvent(screen.getByRole("dialog"), new Event("cancel", { cancelable: true })); // Escape
  fail();
  await pass();
  expect(screen.getByRole("alert").textContent).toMatch(/Check your internet/);
  expect([typed("Question"), typed("Answer")]).toEqual(["Q", "A"]);
  await press("Don't save");
  await press("Add an answer");
  expect(typed("Question")).toBe("");
  expect(screen.queryByRole("alert")).toBeNull();
});

test("near the end it says how much is left, and too much is refused without cutting it", async () => {
  await open();
  await press("Add an answer");
  type("Question", "q".repeat(249));
  expect(screen.queryByText(/letters/)).toBeNull();
  type("Question", "q".repeat(250));
  expect(screen.getByText("50 letters left")).toBeDefined();
  type("Question", "q".repeat(299));
  expect(screen.getByText("1 letter left")).toBeDefined();
  type("Answer", "a".repeat(2003));
  expect(screen.getByText("3 letters too many")).toBeDefined();
  await press("Save answer");
  expect(screen.getByRole("alert").textContent).toMatch(/2,000 letters or fewer/);
  expect(typed("Answer")).toHaveLength(2003);
  expect(send).not.toHaveBeenCalled();
});

test("an answer is changed and removed", async () => {
  const id = "0b0a3d0e-7a51-4b0e-9d4e-222222222222";
  rows = [row(id, { faq_question: "Question 1", faq_answer: "Answer 1" }), row("2")];
  await open();
  await press("Change Question 1");
  expect(screen.getByRole("dialog", { name: "Change this answer" })).toBeDefined();
  expect([typed("Question"), typed("Answer")]).toEqual(["Question 1", "Answer 1"]);
  type("Answer", "New");
  await press("Save answer");
  expect(sent()).toEqual([
    "POST",
    "/api/bots/bot-1/faqs",
    { sourceId: id, question: "Question 1", answer: "New" },
  ]);
  expect(screen.queryByRole("dialog")).toBeNull();
  send.mockClear();

  await press("Remove Question 2");
  expect(screen.getByRole("dialog", { name: "Remove this answer?" }).textContent).toMatch(
    /forget “Question 2”/,
  );
  await press("Keep it");
  expect(send).not.toHaveBeenCalled();
  await press("Remove Question 2");
  send.mockImplementation(async () => {
    rows = [row("1")];
    return Response.json({});
  });
  await press("Remove answer");
  expect(sent()).toEqual(["DELETE", "/api/sources/2", undefined]);
  expect(screen.queryByText("Question 2")).toBeNull();
  expect(screen.getByText("1 of the 50 answers in your plan")).toBeDefined();
});

test("a full plan says so before anyone types", async () => {
  max = 1;
  rows = [row("1")];
  await open();
  expect(screen.getByText("Your plan is full. Remove an answer to add a new one.")).toBeDefined();
  expect(button("Add an answer").disabled).toBe(true);
  expect(button("Change Question 1").disabled).toBe(false);
});

test("answers come 50 at a time, and a new one is shown first", async () => {
  max = 500;
  rows = Array.from({ length: 51 }, (_, i) => row(String(i + 1)));
  await open();
  expect(screen.getByText("1 to 50 of 51")).toBeDefined();
  await press("Next");
  expect(screen.getByText("Question 51")).toBeDefined();
  await press("Add an answer");
  type("Question", "Q");
  type("Answer", "A");
  await press("Save answer");
  expect(screen.getByText("1 to 50 of 51")).toBeDefined();
});

test("when the list can't load it says so, and comes back by itself", async () => {
  list.mockReturnValue({ error: {} });
  await open();
  expect(screen.getByRole("alert").textContent).toMatch(/couldn't load your answers/);
  rows = [row("1")];
  list.mockImplementation(() => ({ data: rows, count: 1 }));
  await pass(3000);
  expect(screen.getByText("Question 1")).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();
});

test("a link from another screen opens the box once", async () => {
  history.replaceState(null, "", "/app/bot/knows#add-answer");
  await open(false);
  expect(screen.getByRole("dialog", { name: "Add an answer" })).toBeDefined();
  expect(screen.getByRole("tab", { selected: true }).textContent).toBe("Answers");
  expect(location.hash).toBe("");
  await press("Don't save");
  expect(screen.queryByRole("dialog")).toBeNull();
});
