import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { OwnerGate } from "../../../../../components/Owner";
import { answers, getSession, type Query, settled, step } from "../../../../../test/fake-db";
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
  answers.accounts = () => ({ data: { ...settled, plans: { max_pages: 50, max_faqs: max } } });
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
async function pass(ms = 0) {
  // Second by second, because the screen only follows after each `act`.
  for (let left = ms; left > 1000; left -= 1000) await act(() => vi.advanceTimersByTimeAsync(1000));
  await act(() => vi.advanceTimersByTimeAsync(ms % 1000 || Math.min(ms, 1000)));
}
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
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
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
    row("6", { status: "pending", updated_at: ago(61) }),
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
    "Question 6Answer 6WaitingThis is taking a bit longer.",
    "Question 4Answer 4Not learnedYour bot can't learn more today. Please try again tomorrow.Try again",
    "Question 5Answer 5Not updatedYour bot still uses the old answer. Something went wrong. Please try again. If it still doesn't work, try again tomorrow.Try again",
  ]);
  expect(screen.getByText("6 of the 50 answers in your plan")).toBeDefined();
  expect(list.mock.calls[0]?.[0].steps.slice(1)).toEqual([
    ["eq", "bot_id", "bot-1"],
    ["eq", "type", "faq"],
    ["order", "created_at", { ascending: false }],
    ["order", "id"],
    ["range", 0, 49],
    ["abortSignal", expect.any(AbortSignal)],
  ]);
  // The plan's count is over all the owner's bots, and every state, as in save_faq.
  expect(used.mock.calls[0]?.[0].steps.slice(1)).toEqual([
    ["eq", "type", "faq"],
    ["abortSignal", expect.any(AbortSignal)],
  ]);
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
    {
      sourceId: expect.stringMatching(uuid),
      question: "Do you deliver?",
      answer: "Yes.\nEvery day.",
    },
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

test("a message that got lost ends in Try again, which leaves the text to the database", async () => {
  rows = [row("1", { status: "pending", updated_at: ago(0) })];
  await open();
  expect(screen.queryByRole("button", { name: /^Try again/ })).toBeNull();
  await pass(123_000);
  send.mockResolvedValueOnce(
    Response.json({ error: { code: "INTERNAL", message: "It broke." } }, { status: 500 }),
  );
  await press("Try again: Question 1");
  expect(screen.getByRole("alert").textContent).toBe("It broke.");
  // Changed on another phone meanwhile, so this one must not send what it shows.
  let done = () => {};
  send.mockReturnValueOnce(
    new Promise((ok) => {
      done = () => {
        rows = [
          row("1", {
            faq_answer: "Newer",
            status: "pending",
            updated_at: new Date().toISOString(),
          }),
        ];
        ok(Response.json({}));
      };
    }),
  );
  await press("Try again: Question 1");
  expect(sent(1)).toEqual(["POST", "/api/sources/1/learn", undefined]);
  expect(button("Try again: Question 1").disabled).toBe(true);
  done();
  await pass();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByText("Newer")).toBeDefined();
  expect(screen.getByText("Your bot will use this within a minute.")).toBeDefined();
});

test("an answer that is learned late, or fails first, still becomes Learned by itself", async () => {
  rows = [row("1", { status: "pending", updated_at: ago(0) })];
  await open();
  await pass(150_000);
  const loads = list.mock.calls.length;
  await pass(60_000);
  expect(list.mock.calls.length - loads).toBeLessThanOrEqual(2); // it looks less often now
  rows = [row("1")];
  await pass(30_000);
  expect(screen.getByText("Learned")).toBeDefined();

  // An older message fails after the owner tried again, and then the new one works.
  rows = [row("1", { status: "pending", updated_at: ago(3600) })];
  fireEvent.click(screen.getByRole("tab", { name: "Pages" }));
  fireEvent.click(screen.getByRole("tab", { name: "Answers" }));
  await pass();
  rows = [row("1", { status: "failed", status_reason: "stopped" })];
  await press("Try again: Question 1");
  expect(screen.getByText("Not learned")).toBeDefined();
  rows = [row("1")];
  await pass(3000);
  expect(screen.getByText("Learned")).toBeDefined();
});

test.each([
  ["3 minutes ahead", 3 * 60],
  ["a day behind", -24 * 60 * 60],
])("a phone whose clock is %s still sees it, and doesn't load for ever", async (_, seconds) => {
  rows = [row("1", { status: "pending", updated_at: ago(seconds) })];
  await open();
  await pass(600_000);
  expect(list.mock.calls.length).toBeLessThan(65);
  expect(button("Try again: Question 1")).toBeDefined();
  rows = [row("1")];
  await pass(30_000);
  expect(screen.getByText("Learned")).toBeDefined();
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
  expect([button("Saving…").disabled, button("Not now").disabled]).toEqual([true, true]);
  fireEvent(screen.getByRole("dialog"), new Event("cancel", { cancelable: true })); // Escape
  fail();
  await pass();
  expect(screen.getByRole("alert").textContent).toMatch(/Check your internet/);
  expect([typed("Question"), typed("Answer")]).toEqual(["Q", "A"]);

  // Closed in any way, a new answer waits for the next time. The id stays, so it can't be saved twice.
  type("Answer", "A2");
  fireEvent(screen.getByRole("dialog"), new Event("cancel", { cancelable: true }));
  fireEvent.click(screen.getByRole("tab", { name: "Pages" }));
  fireEvent.click(screen.getByRole("tab", { name: "Answers" }));
  await pass();
  await press("Add an answer");
  expect([typed("Question"), typed("Answer")]).toEqual(["Q", "A2"]);
  expect(screen.queryByRole("alert")).toBeNull();
  await press("Save answer");
  expect(sent(1)[2].sourceId).toBe(sent(0)[2].sourceId);
  await press("Add an answer");
  expect(typed("Question")).toBe("");
});

test("when only the reply got lost, the next new answer starts empty and gets its own id", async () => {
  await open();
  await press("Add an answer");
  type("Question", "Q ");
  type("Answer", "A");
  send.mockImplementationOnce(async () => {
    rows = [row(sent()[2].sourceId, { faq_question: "Q", faq_answer: "A" })];
    throw new TypeError("offline");
  });
  await press("Save answer");
  await press("Not now");
  expect(screen.getByText("Q")).toBeDefined(); // it was saved after all
  await press("Add an answer");
  expect(typed("Question")).toBe("");
  type("Question", "Q2");
  type("Answer", "A2");
  await press("Save answer");
  expect(sent(1)[2].sourceId).not.toBe(sent(0)[2].sourceId);
});

test("a save without a reply gives up after 20 seconds, and the text stays", async () => {
  const late = new AbortController();
  const limit = vi.spyOn(AbortSignal, "timeout").mockReturnValue(late.signal);
  send.mockImplementationOnce(
    (_, { signal }: RequestInit) =>
      new Promise((_, no) => signal?.addEventListener("abort", () => no(signal.reason))),
  );
  await open();
  await press("Add an answer");
  type("Question", "Q");
  type("Answer", "A");
  await press("Save answer");
  expect(limit).toHaveBeenCalledWith(20_000);
  late.abort();
  await pass();
  expect(screen.getByRole("alert").textContent).toMatch(/Check your internet/);
  expect(button("Save answer").disabled).toBe(false);
  expect(typed("Question")).toBe("Q");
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
  // The error goes when the text changes, so the count is back.
  type("Answer", "a".repeat(2001));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByText("1 letter too many")).toBeDefined();
  type("Answer", ` ${"a".repeat(2000)}  `); // spaces around it aren't saved
  expect(screen.getByText("0 letters left")).toBeDefined();
  type("Answer", "😀".repeat(2000)); // one letter each, as when it is checked
  expect(screen.getByText("0 letters left")).toBeDefined();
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
  const note = screen.getByText("Your plan is full. Remove an answer to add a new one.");
  expect(button("Add an answer").disabled).toBe(true);
  expect(button("Change Question 1").disabled).toBe(false);
  expect(document.activeElement).not.toBe(note);
  expect(screen.getByRole("link", { name: "See plans" })).toBeDefined();
});

test("with more answers than a smaller plan has room for, it says how many must go", async () => {
  max = 2;
  rows = [row("1"), row("2"), row("3")];
  await open();
  expect(screen.getByText(/^You have 3 answers, and your plan has room for 2\./)).toBeDefined();
  expect(screen.getByText(/when you have fewer than 2 answers/)).toBeDefined();
  expect(button("Add an answer").disabled).toBe(true);
});

test("on a full plan no other way opens the box either, and leads to the reason", async () => {
  answers.jobs = () => ({ data: [{ status: "failed", error: "website_closed" }] });
  max = 1;
  rows = [row("1")];
  await open(false);
  await press("Add an answer"); // on the card about the website
  expect(screen.getByRole("tab", { selected: true }).textContent).toBe("Answers");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement?.textContent).toMatch(/^Your plan is full/);
});

test("an answer refused by a full plan is still there after making room", async () => {
  max = 2;
  rows = [row("1")];
  await open();
  await press("Add an answer");
  type("Question", "Q");
  type("Answer", "A long answer");
  // Another phone was faster.
  rows = [row("2"), row("1")];
  const message = "Your plan is full. Remove an answer to add a new one.";
  send.mockResolvedValueOnce(
    Response.json({ error: { code: "LIMIT_REACHED", message } }, { status: 409 }),
  );
  await press("Save answer");
  expect(screen.getByRole("alert").textContent).toBe(message);
  await press("Not now");
  await press("Remove Question 2");
  rows = [row("1")];
  await press("Remove answer");
  await press("Add an answer");
  expect(typed("Answer")).toBe("A long answer");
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
  await press("Next");
  rows[50] = row("0b0a3d0e-7a51-4b0e-9d4e-222222222222", { faq_question: "Question 51" });
  await press("Back");
  await press("Next");
  await press("Change Question 51");
  await press("Save answer");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByText("51 to 51 of 51")).toBeDefined(); // a changed one stays where it is
  rows.pop();
  await press("Remove Question 51");
  await press("Remove answer");
  expect(screen.getByText("Question 50")).toBeDefined(); // the last part is gone
});

test("a slow old list doesn't replace a newer one", async () => {
  max = 500;
  rows = Array.from({ length: 51 }, (_, i) => row(String(i + 1)));
  await open();
  let slow = () => {};
  const old = { data: [row("51")], count: 51 };
  list.mockImplementationOnce(() => new Promise((ok) => (slow = () => ok(old))) as never);
  await press("Next");
  // Leaving this part, and coming back to the first.
  fireEvent.click(button("Back"));
  await pass();
  slow();
  await pass();
  expect(screen.getByText("1 to 50 of 51")).toBeDefined();
  expect(screen.queryByText("Question 51")).toBeNull();
});

test("it asks every 3 seconds, not more after other loads, and stops when the owner leaves", async () => {
  rows = [row("1", { status: "pending", updated_at: ago(0) })];
  await open();
  for (let i = 0; i < 3; i++) {
    await press("Add an answer");
    await press("Not now"); // loads the list
    await pass(700);
  }
  const before = list.mock.calls.length;
  await pass(30_000);
  expect(list.mock.calls.length - before).toBeLessThanOrEqual(10);
  fireEvent.click(screen.getByRole("tab", { name: "Pages" }));
  await pass();
  const loads = list.mock.calls.length;
  await pass(60_000);
  expect(list).toHaveBeenCalledTimes(loads);
});

test("a removal that may have worked loads the list again", async () => {
  rows = [row("1")];
  await open();
  await press("Remove Question 1");
  send.mockImplementationOnce(async () => {
    rows = [];
    throw new TypeError("offline");
  });
  await press("Remove answer");
  expect(screen.getByRole("alert").textContent).toMatch(/Check your internet/);
  await press("Keep it");
  expect(screen.getByText("No answers yet")).toBeDefined();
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
  await press("Not now");
  expect(screen.queryByRole("dialog")).toBeNull();
});
