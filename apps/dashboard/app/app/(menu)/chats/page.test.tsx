import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { OwnerGate } from "../../../../components/Owner";
import { answers, getSession, type Query, step } from "../../../../test/fake-db";
import { KeepList, useKept } from "./kept";
import Chats from "./page";

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/app/chats",
  useSearchParams: () => new URLSearchParams(address),
}));
const router = { replace: vi.fn() };
let address: string;
let seenAt: string | null;
const listChats = vi.hoisted(() => vi.fn());
vi.mock("../../../../lib/supabase", async () => {
  const fake = await import("../../../../test/fake-db");
  const rpc = (name: string, args: object) => ({
    abortSignal: async (signal: AbortSignal) => ({
      error: null,
      ...(await listChats(name, args, signal)),
    }),
  });
  return { supabase: () => ({ ...fake.supabase(), rpc }) };
});

const now = new Date("2026-12-24T10:00:00Z");
const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000).toISOString();
const chat = (id: string, seconds: number, more = {}) => ({
  id,
  first_question: `Question ${id}` as string | null,
  last_message_at: ago(seconds),
  unanswered_count: 0,
  has_lead: false,
  ...more,
});
/** From `from` to `to`, one a minute, the newest first. */
const many = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => chat(`${from + i}`, (from + i) * 60));
let rows: ReturnType<typeof chat>[];
const newest = vi.fn<(query: Query) => object | Promise<object>>();
const scrollTo = vi.fn();
let top: number;

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ now });
  rows = [];
  address = "";
  seenAt = null;
  top = 200;
  getSession.mockResolvedValue({ data: { session: { user: { email: "priya@example.com" } } } });
  const bot = { id: "bot-1", name: "A Help", store_name: "a.in", website_url: "https://a.in" };
  answers.bots = (query) =>
    step(query, "single") // is the button on the website?
      ? { data: { allowed_domains: ["a.in"], last_seen_at: seenAt } }
      : { data: [bot] };
  answers.conversations = newest;
  newest.mockImplementation(() => ({ data: rows.slice(0, 1) }));
  // As the database does: 31 of them, after the last one seen.
  listChats.mockImplementation((_, { p_before_id }) => {
    const from = rows.findIndex(({ id }) => id === p_before_id) + 1;
    return { data: rows.slice(from, from + 31) };
  });
  vi.stubGlobal("scrollTo", scrollTo);
  vi.spyOn(HTMLUListElement.prototype, "getBoundingClientRect").mockImplementation(
    () => ({ top }) as DOMRect,
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function pass(ms = 0) {
  for (let left = ms; left > 1000; left -= 1000) await act(() => vi.advanceTimersByTimeAsync(1000));
  await act(() => vi.advanceTimersByTimeAsync(ms % 1000 || Math.min(ms, 1000)));
}
const press = async (name: string) => {
  fireEvent.click(screen.getByRole("button", { name }));
  await pass();
};
const search = (value: string) =>
  fireEvent.change(screen.getByRole("searchbox", { name: "Search your chats" }), {
    target: { value },
  });
const shown = () => screen.queryAllByRole("listitem").map((item) => item.textContent);
const links = () =>
  screen
    .getAllByRole("listitem")
    .map((item) => within(item).getByRole("link").getAttribute("href")?.split("=")[1]);
const asked = () => listChats.mock.calls.map(([, args]) => args);
const said = () => screen.getAllByRole("status")[0]?.textContent;
function Page({ at = "list" }) {
  return (
    <OwnerGate>
      <KeepList>{at === "list" ? <Chats /> : <Deletes />}</KeepList>
    </OwnerGate>
  );
}
async function open() {
  const page = render(<Page />);
  await pass();
  return page;
}

test("with no chats yet it says what to do, and the first one comes by itself", async () => {
  await open();
  expect(screen.getByText("No chats yet")).toBeDefined();
  expect(screen.getByRole("link", { name: "Add to your website" }).getAttribute("href")).toBe(
    "/app/bot/install",
  );
  expect(screen.queryByRole("searchbox")).toBeNull();
  rows = [chat("a", -1)];
  await pass(3000);
  expect(links()).toEqual(["a"]);
  expect(said()).toBe("1 new chat");
  expect(screen.getByRole("searchbox")).toBeDefined();
});

test("with the bot on the website and no chats yet, there is nothing to add", async () => {
  seenAt = ago(60);
  await open();
  expect(screen.getByText("No chats yet")).toBeDefined();
  expect(screen.getByText(/^Your bot is on your website. When a visitor asks/)).toBeDefined();
  expect(screen.queryByRole("link", { name: "Add to your website" })).toBeNull();
});

test("Home's link opens it with only the chats it couldn't answer", async () => {
  address = "show=unanswered";
  await open();
  const choice = screen.getByRole("radio", { name: "Couldn't answer" }) as HTMLInputElement;
  expect(choice.checked).toBe(true);
  expect(asked()).toMatchObject([{ p_filter: "unanswered" }]);
});

test("each chat shows its question as text, its time and its marks", async () => {
  const attack = "<img src=x onerror=alert(1)>";
  const long = "க".repeat(200);
  rows = [
    chat("1", 60, { first_question: attack, has_lead: true, unanswered_count: 2 }),
    chat("2", 120, { first_question: long }),
    chat("3", 86_400 * 2, { first_question: null, has_lead: true }),
    chat("4", 86_400 * 360, { first_question: "क्या COD है?" }),
  ];
  await open();
  expect(document.querySelector("img")).toBeNull();
  const texts = shown();
  expect(texts[0]).toMatch(/^<img src=x onerror=alert\(1\)>\d+:\d\d.*EnquiryCouldn't answer$/);
  expect(texts[1]?.startsWith(long)).toBe(true);
  expect(texts[2]).toMatch(/^No question, only their details2\d Dec.*Enquiry$/);
  expect(texts[3]).toMatch(/^क्या COD है\?.*2025/);
  expect(screen.getAllByRole("link")[0]?.getAttribute("href")).toBe("/app/chats/one?id=1");
  expect(asked()).toEqual([
    { p_bot_id: "bot-1", p_filter: "all", p_search: "", p_before: null, p_before_id: null },
  ]);
  await pass(3000);
  expect(newest).toHaveBeenCalledTimes(2);
  expect(newest.mock.calls[0]?.[0].steps.slice(0, 5)).toEqual([
    ["select", "last_message_at"],
    ["eq", "bot_id", "bot-1"],
    ["eq", "is_preview", false],
    ["order", "last_message_at", { ascending: false }],
    ["limit", 1],
  ]);
  expect(asked()).toHaveLength(1); // nothing new, so the list isn't loaded again
});

test("when loading fails the owner can try again, and a failed check keeps the list", async () => {
  listChats.mockResolvedValueOnce({ data: null, error: { code: "", message: "x" } });
  rows = [chat("1", 60)];
  await open();
  expect(screen.getByRole("alert").textContent).toBe(
    "We couldn't load your chats. Check your internet and try again.",
  );
  await press("Try again");
  expect(links()).toEqual(["1"]);
  newest.mockRejectedValueOnce(new Error("no internet"));
  await pass(3000);
  rows.unshift(chat("2", 0));
  listChats.mockResolvedValueOnce({ data: null, error: { code: "" } });
  await pass(3000);
  expect(links()).toEqual(["1"]);
  expect(screen.queryByRole("alert")).toBeNull();
  await pass(3000);
  expect(links()).toEqual(["2", "1"]);
});

test("a hidden tab doesn't ask", async () => {
  await open();
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  await pass(30_000);
  expect(newest).toHaveBeenCalledTimes(1); // for the first list
  hidden.mockReturnValue(false);
  await pass(3000);
  expect(newest).toHaveBeenCalledTimes(2);
});

test("older chats come 30 at a time, stay when a new one comes, and get the focus", async () => {
  rows = many(1, 65);
  await open();
  expect(links()).toHaveLength(30);
  await press("Show older chats");
  expect(links()).toHaveLength(60);
  expect(document.activeElement?.getAttribute("href")).toBe("/app/chats/one?id=31");
  expect(asked()[1]).toMatchObject({ p_before: ago(1800), p_before_id: "30" });

  rows.unshift(chat("new", -5));
  await pass(3000);
  expect(links()).toEqual(["new", ...many(1, 60).map(({ id }) => id)]);

  listChats.mockResolvedValueOnce({ data: null, error: { code: "" } });
  await press("Show older chats");
  expect(screen.getByRole("alert").textContent).toMatch(/^We couldn't load older chats/);
  await press("Show older chats");
  expect(links()).toHaveLength(66);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.queryByRole("button", { name: "Show older chats" })).toBeNull();
});

test("more than 30 new ones leave no gap between the new and the old", async () => {
  rows = many(100, 140);
  await open();
  await press("Show older chats");
  rows = [...many(1, 40), ...rows];
  await pass(3000);
  expect(links()).toEqual(many(1, 30).map(({ id }) => id));
  await press("Show older chats");
  expect(links()).toHaveLength(60);
  expect(links()[30]).toBe("31");
});

test("a new chat doesn't move the list while the owner is busy with it", async () => {
  rows = many(1, 3);
  await open();
  // Further down
  top = -300;
  rows.unshift(chat("a", 0));
  await pass(3000);
  expect(links()).toEqual(["1", "2", "3"]);
  expect(said()).toBe("1 new chat");
  rows.unshift(chat("b", -2));
  await pass(3000);
  expect(links()).toEqual(["1", "2", "3"]);
  await press("2 new chats");
  expect(links()).toEqual(["b", "a", "1", "2", "3"]);
  expect(scrollTo).toHaveBeenLastCalledWith(0, 0);
  expect(document.activeElement).toBe(screen.getByRole("list"));
  expect(screen.queryByRole("button", { name: /new chat/ })).toBeNull();

  // On top, with a finger down, and then with a finger that has just left
  top = 200;
  rows.unshift(chat("c", -7));
  fireEvent.pointerDown(document.body);
  await pass(6000);
  expect(links()[0]).toBe("b");
  expect(screen.getByRole("button", { name: "1 new chat" })).toBeDefined();
  fireEvent.pointerUp(document.body);
  await pass(6000);
  expect(links()[0]).toBe("c");
});

test("a tap right after the list moved by itself opens nothing", async () => {
  rows = many(1, 2);
  await open();
  rows.unshift(chat("a", 0));
  await pass(3000);
  const row = screen.getAllByRole("link")[0] as HTMLElement;
  const opened = vi.fn((event: Event) => event.preventDefault());
  row.addEventListener("click", opened);
  expect(fireEvent.click(row, { detail: 1 })).toBe(false);
  expect(opened).not.toHaveBeenCalled();
  await pass(600);
  fireEvent.click(row, { detail: 1 });
  expect(opened).toHaveBeenCalledOnce();
  // Loaded again, but everything is where it was.
  rows = [chat("a", -10, { has_lead: true }), ...rows.slice(1)];
  await pass(3000);
  expect(shown()[0]).toContain("Enquiry");
  fireEvent.click(row, { detail: 1 });
  expect(opened).toHaveBeenCalledTimes(2);
});

test("an old chat with a new question moves to the top, once", async () => {
  rows = many(1, 3);
  await open();
  rows = [chat("3", 0, { unanswered_count: 1 }), ...many(1, 2)];
  await pass(3000);
  expect(links()).toEqual(["3", "1", "2"]);
  expect(shown()[0]).toContain("Couldn't answer");
  expect(said()).toBe(""); // not a new chat, so nobody is interrupted
});

test("search waits until the owner stops typing, and a slow old answer never wins", async () => {
  rows = many(1, 2);
  await open();
  let answerSlow = (_: object) => {};
  const slow = new Promise<object>((resolve) => {
    answerSlow = resolve;
  });
  listChats.mockImplementation((_, { p_search }) =>
    p_search === "deli" ? slow : { data: [chat(p_search || "all", 5)] },
  );
  for (const text of ["d", "de", "del", " deli"]) {
    search(text);
    await pass(100);
  }
  expect(asked()).toHaveLength(1);
  await pass(300);
  expect(asked()).toHaveLength(2);
  expect(asked()[1]).toMatchObject({ p_search: "deli", p_filter: "all" });
  const signal = listChats.mock.calls[1]?.[2] as AbortSignal;
  search("delivery");
  await pass(400);
  expect(links()).toEqual(["delivery"]);
  expect(said()).toBe("1 chat found");
  expect(signal.aborted).toBe(true);
  answerSlow({ data: [chat("old", 1)] });
  await pass();
  expect(links()).toEqual(["delivery"]);
});

test("the filters, nothing found, and the way back to all", async () => {
  rows = many(1, 2);
  await open();
  listChats.mockImplementation((_, { p_filter, p_search }) => ({
    data: p_filter === "all" && !p_search ? rows : [],
  }));
  fireEvent.click(screen.getByRole("radio", { name: "With an enquiry" }));
  await pass();
  expect(asked()[1]).toMatchObject({ p_filter: "lead" });
  expect(screen.getByText("There are none of these yet.")).toBeDefined();
  fireEvent.click(screen.getByRole("radio", { name: "Couldn't answer" }));
  search("cod");
  await pass(400);
  expect(asked().at(-1)).toMatchObject({ p_filter: "unanswered", p_search: "cod" });
  expect(screen.getByRole("heading", { name: "No chats found" })).toBeDefined();
  expect(said()).toBe("No chats found");
  await press("Show all chats");
  expect(links()).toEqual(["1", "2"]);
  expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("");
  expect((screen.getByRole("radio", { name: "All" }) as HTMLInputElement).checked).toBe(true);
});

test("a search stays while new chats come, and only fitting ones show", async () => {
  rows = many(1, 2);
  await open();
  search("two");
  await pass(400);
  rows.unshift(chat("a", 0));
  await pass(3000);
  expect(asked().at(-1)).toMatchObject({ p_search: "two" });
  expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("two");
});

test("back from a chat, the search, the older chats and the place are the same", async () => {
  rows = many(1, 40);
  const page = await open();
  search("question");
  await pass(400);
  await press("Show older chats");
  vi.stubGlobal("scrollY", 1234);
  const row = screen.getAllByRole("link")[33] as HTMLElement;
  // The next screen starts at its top, before React has kept anything.
  row.addEventListener("click", (event) => event.preventDefault());
  act(() => {
    row.click();
    vi.stubGlobal("scrollY", 0);
  });
  page.rerender(<Page at="one" />);
  const before = asked().length;
  page.rerender(<Page />);
  await pass();
  expect(links()).toHaveLength(40);
  expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("question");
  expect(scrollTo).toHaveBeenLastCalledWith(0, 1234);
  await pass(3000);
  expect(asked()).toHaveLength(before);
});

test("a filter or a search is loaded once, also when the newest chat isn't in it", async () => {
  rows = many(1, 2);
  await open();
  listChats.mockImplementation(() => ({ data: rows.slice(1) }));
  fireEvent.click(screen.getByRole("radio", { name: "Couldn't answer" }));
  await pass(9000);
  expect(asked()).toHaveLength(2);
  // A chat that comes between the two questions is new.
  newest.mockResolvedValueOnce({ data: [{ last_message_at: ago(500) }] });
  fireEvent.click(screen.getByRole("radio", { name: "All" }));
  await pass(3000);
  expect(asked()).toHaveLength(4);
});

/** Presses "Show older chats", and lets the test answer later. */
async function slowOlder() {
  let answer = (_: object) => {};
  listChats.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        answer = resolve;
      }),
  );
  await press("Show older chats");
  return answer;
}

test("older chats stay when the same list was loaded again meanwhile", async () => {
  rows = many(1, 40);
  await open();
  const answer = await slowOlder();
  rows[0] = chat("1", 1, { has_lead: true }); // the same 30, with a new time
  await pass(3000);
  expect(shown()[0]).toContain("Enquiry");
  answer({ data: rows.slice(30) });
  await pass();
  expect(links()).toHaveLength(40);
  expect(document.activeElement?.getAttribute("href")).toBe("/app/chats/one?id=31");
});

test("older chats of another filter don't matter any more, also when they fail", async () => {
  rows = many(1, 40);
  await open();
  let answer = await slowOlder();
  fireEvent.click(screen.getByRole("radio", { name: "Couldn't answer" }));
  await pass();
  answer({ data: null, error: { code: "" } });
  await pass();
  expect(screen.queryByRole("alert")).toBeNull();
  answer = await slowOlder();
  fireEvent.click(screen.getByRole("radio", { name: "All" }));
  await pass();
  answer({ data: rows.slice(30) });
  await pass();
  expect(links()).toHaveLength(30);
});

function Deletes() {
  const [, setKept] = useKept();
  return (
    <button type="button" onClick={() => setKept((kept) => ({ ...kept, y: 900, deleted: true }))}>
      Delete
    </button>
  );
}

test("after deleting a chat the owner sees and hears it, at the top", async () => {
  rows = many(1, 3);
  const page = await open();
  page.rerender(<Page at="one" />);
  await press("Delete");
  page.rerender(<Page />);
  await pass();
  expect(scrollTo).toHaveBeenLastCalledWith(0, 0);
  expect(document.activeElement?.textContent).toBe("The chat is deleted.");
});

test("after midnight a time gets its day, also when the tab was hidden", async () => {
  const night = new Date(2026, 11, 24, 23, 58);
  vi.setSystemTime(night);
  rows = [chat("1", 0, { last_message_at: night.toISOString() })];
  await open();
  expect(shown()[0]).not.toContain("Dec");
  await pass(180_000);
  expect(shown()[0]).toContain("24 Dec");
  vi.setSystemTime(new Date(2027, 0, 1, 9));
  fireEvent(document, new Event("visibilitychange"));
  expect(shown()[0]).toMatch(/24 Dec 2026/);
});
