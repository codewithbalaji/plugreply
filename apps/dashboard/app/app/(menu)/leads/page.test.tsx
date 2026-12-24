import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { OwnerGate } from "../../../../components/Owner";
import { answers, getSession, type Query, step } from "../../../../test/fake-db";
import Leads from "./page";

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/app/leads",
}));
const router = { replace: vi.fn() };
vi.mock("../../../../lib/supabase", () => import("../../../../test/fake-db"));

const agreed = "By sharing, you agree that A may contact you about your question.";
/** Number 0 is the newest. The ids run the other way, as random ones can. */
const row = (n: number, more: Partial<Record<string, string | null>> = {}) => ({
  id: String(9999 - n).padStart(4, "0"),
  conversation_id: `chat-${n}` as string | null,
  name: `Visitor ${n}` as string | null,
  phone: "+919876543210" as string | null,
  email: null as string | null,
  consent_text: agreed,
  consent_at: new Date(Date.UTC(2026, 11, 24, 9, 40) - n * 60_000).toISOString(),
  created_at: new Date(Date.UTC(2026, 11, 24, 9, 40) - n * 60_000).toISOString(),
  ...more,
});
let rows: ReturnType<typeof row>[];
/** What fails now: the list, the check for new ones, the file or the deleting. */
let broken: string[];
const kindOf = (query: Query) => {
  if (step(query, "delete")) return "delete";
  if (step(query, "range")) return "list";
  return step(query, "gt") ? "file" : "check";
};
const asked = vi.fn<(kind: string, query: Query) => void>();
const times = (kind: string) => asked.mock.calls.filter(([k]) => k === kind).length;
const files: Blob[] = [];
const clicked = vi.fn<(link: HTMLAnchorElement) => void>();

const scrollTo = vi.fn();
/** Where the list begins on the screen. Above it, when the owner has scrolled down. */
let top: number;

beforeAll(() => {
  // jsdom doesn't have these.
  vi.stubGlobal("scrollTo", scrollTo);
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close() {},
  });
  Object.assign(URL, {
    createObjectURL: (blob: Blob) => `blob:${files.push(blob)}`,
    revokeObjectURL: vi.fn(),
  });
});
beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ now: new Date("2026-12-24T10:00:00Z") });
  files.length = 0;
  rows = [];
  broken = [];
  top = 0;
  vi.spyOn(HTMLUListElement.prototype, "getBoundingClientRect").mockImplementation(
    () => ({ top }) as DOMRect,
  );
  getSession.mockResolvedValue({ data: { session: { user: { email: "priya@example.com" } } } });
  answers.bots = () => ({ data: [{ id: "bot-1", website_url: "https://a.in" }] });
  answers.leads = (query) => {
    const kind = kindOf(query);
    asked(kind, query);
    if (broken.includes(kind)) return { error: {} };
    if (kind === "delete") {
      const id = step(query, "eq")?.[1];
      const gone = rows.filter((one) => one.id === id);
      rows = rows.filter((one) => one.id !== id);
      return { data: gone };
    }
    const count = rows.length;
    if (kind === "list") {
      const [from, to] = step(query, "range") as [number, number];
      return { data: rows.slice(from, to + 1), count };
    }
    if (kind === "file") {
      const after = step(query, "gt")?.[1] as string;
      const byId = rows.toSorted((a, b) => (a.id < b.id ? -1 : 1));
      // Fewer than asked for, as a database with a smaller limit does.
      return { data: byId.filter(({ id }) => after.length > 9 || id > after).slice(0, 100) };
    }
    return {
      data: rows.toSorted((a, b) => (a.consent_at < b.consent_at ? 1 : -1)).slice(0, 1),
      count,
    };
  };
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    clicked(this);
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** In small steps, because React draws only between them. */
const pass = async (ms = 0) => {
  await act(() => vi.advanceTimersByTimeAsync(0));
  for (let gone = 0; gone < ms; gone += 500) await act(() => vi.advanceTimersByTimeAsync(500));
};
const open = async () => {
  render(
    <OwnerGate>
      <Leads />
    </OwnerGate>,
  );
  await pass();
};
const press = async (name: string | RegExp) => {
  fireEvent.click(screen.getByRole("button", { name }));
  await pass();
};
const items = () => screen.queryAllByRole("listitem");
const href = (name: string | RegExp) => screen.getByRole("link", { name }).getAttribute("href");
const text = (blob?: Blob) =>
  new Promise<string>((done) => {
    const reader = new FileReader();
    reader.onload = () => done(Buffer.from(reader.result as ArrayBuffer).toString("utf8"));
    reader.readAsArrayBuffer(blob as Blob);
  });

test("no enquiries yet, and nothing to download", async () => {
  await open();
  expect(screen.getByText("No enquiries yet")).toBeDefined();
  expect(screen.queryByRole("button", { name: "Download" })).toBeNull();
  expect(href("Enquiry settings")).toBe("/app/bot/rules#ask");
});

test("each enquiry has its name, its ways to answer and its chat", async () => {
  rows = [
    row(0),
    row(1, { name: null, phone: null, email: "a+b@shop.in" }),
    row(2, { conversation_id: null, email: "c@shop.in" }),
  ];
  await open();
  const [first, second, third] = items() as [HTMLElement, HTMLElement, HTMLElement];
  expect(first.textContent).toMatch(
    /^Visitor 024 Dec 2026 at \d+:\d\d [ap]m98765 43210WhatsAppOpen chat$/i,
  );
  const links = (item: HTMLElement) =>
    within(item)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));
  expect(links(first)).toEqual([
    "tel:+919876543210",
    "https://wa.me/919876543210",
    "/app/chats/one?id=chat-0",
  ]);
  expect(within(second).getByText("No name")).toBeDefined();
  expect(links(second)).toEqual(["mailto:a%2Bb@shop.in", "/app/chats/one?id=chat-1"]);
  expect(within(third).getByText("The chat is deleted")).toBeDefined();
  expect(links(third)).toEqual([
    "tel:+919876543210",
    "https://wa.me/919876543210",
    "mailto:c@shop.in",
  ]);
  expect(screen.getByText("3 enquiries")).toBeDefined();
  const query = asked.mock.calls.find(([kind]) => kind === "list")?.[1] as Query;
  expect(step(query, "eq")).toEqual(["bot_id", "bot-1"]);
  expect(step(query, "order")).toEqual(["created_at", { ascending: false }]);
});

test("what strangers typed stays text, and can't add to an address", async () => {
  const name = "<img src=x onerror=alert(1)>";
  rows = [row(0, { name, email: "a@b.in?bcc=c@d.in&body=x" })];
  await open();
  expect(screen.getByText(name)).toBeDefined();
  expect(document.querySelector("img")).toBeNull();
  expect(href(/^Email/)).toBe("mailto:a@b.in%3Fbcc%3Dc%40d.in%26body%3Dx");
  await press(`Delete ${name}`);
  expect(document.querySelector("img")).toBeNull();
});

test("when the list can't load, the owner can try again", async () => {
  rows = [row(0)];
  broken = ["list"];
  await open();
  expect(screen.getByRole("alert").textContent).toBe(
    "We couldn't load your enquiries. Check your internet and try again.",
  );
  expect(screen.queryByText("No enquiries yet")).toBeNull();
  broken = [];
  await press("Try again");
  expect(items()).toHaveLength(1);
  expect(screen.queryByRole("alert")).toBeNull();
});

test("a new or corrected one appears by itself, and the list loads only then", async () => {
  await open();
  await pass(20_000);
  expect(times("list")).toBe(1);
  rows = [row(0)];
  await pass(5_000);
  expect(screen.getByText("Visitor 0")).toBeDefined();
  expect(screen.getByText("1 enquiry").getAttribute("role")).toBe("status");
  rows = [row(0, { name: "Priya", consent_at: "2026-12-24T09:59:00Z" })];
  await pass(5_000);
  expect(screen.getByText("Priya")).toBeDefined();
  await pass(20_000);
  expect(times("list")).toBe(3);
});

test("new ones wait while the owner is further down, and one tap shows them", async () => {
  rows = [row(2)];
  await open();
  top = -300;
  rows = [row(1), row(2)];
  await pass(3_000);
  expect(items()).toHaveLength(1);
  expect(screen.getByRole("button", { name: "1 new enquiry" })).toBeDefined();
  rows = [row(0), row(1), row(2)];
  await pass(3_000);
  expect(items()).toHaveLength(1);
  await press("2 new enquiries");
  expect(items()).toHaveLength(3);
  expect(scrollTo).toHaveBeenLastCalledWith(0, 0);
  expect(document.activeElement?.textContent).toBe("Enquiries");
  expect(screen.queryByRole("button", { name: /new enquir/ })).toBeNull();
});

test("new ones wait for a finger that is down, and for 2 seconds after it", async () => {
  rows = [row(1)];
  await open();
  await pass(2_500); // the next look is in half a second
  fireEvent.pointerDown(document.body);
  rows = [row(0), row(1)];
  await pass(5_000);
  expect(items()).toHaveLength(1);
  fireEvent.pointerUp(document.body);
  await pass(1_500);
  expect(items()).toHaveLength(1);
  await pass(3_000);
  expect(items()).toHaveLength(2);
  expect(screen.queryByRole("button", { name: /new enquir/ })).toBeNull();
});

test("a corrected number waits too, so that a tap calls the number that shows", async () => {
  rows = [row(0)];
  await open();
  top = -300;
  rows = [row(0, { phone: "+919000000000", consent_at: "2026-12-24T09:59:00Z" })];
  await pass(3_000);
  expect(href(/^Call/)).toBe("tel:+919876543210");
  await press("Show what changed");
  expect(href(/^Call/)).toBe("tel:+919000000000");
});

test("a tap right after the list moved does nothing, a key does", async () => {
  rows = [row(1)];
  await open();
  await pass(2_500);
  rows = [row(0), row(1)];
  await pass(500);
  expect(items()).toHaveLength(2);
  const call = screen.getAllByRole("link", { name: /^Call/ })[0] as HTMLElement;
  const isDone = (detail: number) =>
    fireEvent(call, new MouseEvent("click", { bubbles: true, cancelable: true, detail }));
  expect(isDone(1)).toBe(false);
  expect(isDone(0)).toBe(true);
  await pass(1_000);
  expect(isDone(1)).toBe(true);
});

test("on a later page the button leads to the new ones on the first", async () => {
  rows = Array.from({ length: 60 }, (_, n) => row(n + 1));
  await open();
  await press("Next");
  expect(items()).toHaveLength(10);
  top = -300;
  rows = [row(0), ...rows];
  await pass(3_000);
  await press("1 new enquiry");
  expect(items()[0]?.textContent).toMatch(/^Visitor 0/);
});

test("after a reload that failed it goes on by itself, also after a delete", async () => {
  rows = [row(1)];
  await open();
  rows = [row(0), row(1)];
  broken = ["list"];
  await pass(6_000);
  expect(items()).toHaveLength(1);
  broken = [];
  await pass(3_000);
  expect(items()).toHaveLength(2);

  await press("Delete Visitor 0");
  broken = ["list"];
  await press("Delete enquiry");
  expect(screen.getByRole("alert")).toBeDefined();
  broken = [];
  await pass(3_000);
  expect(items()).toHaveLength(1);
  expect(screen.queryByRole("alert")).toBeNull();
});

test("a reload that failed goes on when nothing had changed, too", async () => {
  rows = [row(0)];
  await open();
  broken = ["delete", "list"];
  await press("Delete Visitor 0");
  await press("Delete enquiry");
  await press("Keep it");
  expect(screen.getByRole("alert").textContent).toMatch(/^We couldn't load/);
  broken = [];
  await pass(3_000);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(items()).toHaveLength(1);
});

test("a list that failed at first loads by itself too", async () => {
  rows = [row(0)];
  broken = ["list"];
  await open();
  broken = [];
  await pass(3_000);
  expect(items()).toHaveLength(1);
  expect(screen.queryByRole("alert")).toBeNull();
});

test("a number corrected while the list loads isn't missed", async () => {
  rows = [row(0)];
  const answer = answers.leads as (query: Query) => object;
  answers.leads = (query) => {
    const found = answer(query);
    // Just after the list was read for the first time
    if (kindOf(query) === "list" && times("list") === 1) {
      rows = [row(0, { name: "Priya", consent_at: "2026-12-24T09:59:00Z" })];
    }
    return found;
  };
  await open();
  expect(screen.getByText("Visitor 0")).toBeDefined();
  await pass(3_000);
  expect(screen.getByText("Priya")).toBeDefined();
});

test("every question is about this bot, and in an order that can't change between two parts", async () => {
  rows = [row(0)];
  await open();
  await press("Download");
  await press("Delete Visitor 0");
  await press("Delete enquiry");
  const steps = (kind: string) => asked.mock.calls.find(([k]) => k === kind)?.[1].steps;
  for (const kind of ["list", "check", "file"]) {
    expect(steps(kind)).toContainEqual(["eq", "bot_id", "bot-1"]);
  }
  expect(steps("list")?.filter(([name]) => name === "order")).toEqual([
    ["order", "created_at", { ascending: false }],
    ["order", "id"],
  ]);
  expect(steps("file")?.filter(([name]) => name === "order")).toEqual([["order", "id"]]);
  expect(steps("delete")).toContainEqual(["select", "id"]);
});

test("when only the check for new ones fails, the list stays, and it goes on", async () => {
  rows = [row(1)];
  await open();
  broken = ["check"];
  await pass(20_000);
  expect(items()).toHaveLength(1);
  expect(screen.queryByRole("alert")).toBeNull();
  broken = [];
  rows = [row(0), row(1)];
  await pass(5_000);
  expect(items()).toHaveLength(2);
});

test("it asks nothing while nobody looks", async () => {
  rows = [row(0)];
  await open();
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  await pass(5_000);
  const before = asked.mock.calls.length;
  await pass(60_000);
  expect(asked.mock.calls.length).toBe(before);
  hidden.mockRestore();
});

test("several hundred: 50 at a time", async () => {
  rows = Array.from({ length: 320 }, (_, n) => row(n));
  await open();
  expect(items()).toHaveLength(50);
  expect(screen.getByText("1 to 50 of 320")).toBeDefined();
  await press("Next");
  expect(items()[0]?.textContent).toMatch(/^Visitor 50/);
});

test("deleting asks first, and says when it didn't work", async () => {
  rows = [row(0), row(1, { conversation_id: null })];
  await open();
  await press("Delete Visitor 0");
  expect(screen.getByRole("dialog").textContent).toMatch(
    /“Visitor 0” will be gone for good. The chat stays/,
  );
  await press("Keep it");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(times("delete")).toBe(0);

  await press("Delete Visitor 1");
  expect(screen.getByRole("dialog").textContent).not.toMatch(/The chat stays/);
  broken = ["delete"];
  await press("Delete enquiry");
  expect(screen.getByRole("alert").textContent).toMatch(/^That didn't work/);
  broken = [];
  await press("Delete enquiry");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(items()).toHaveLength(1);
  expect(document.activeElement?.textContent).toBe("Enquiries");
});

test("one that another phone deleted first just goes, and the last one leaves the empty screen", async () => {
  rows = [row(0)];
  await open();
  await press("Delete Visitor 0");
  rows = [];
  await press("Delete enquiry");
  expect(screen.getByText("No enquiries yet")).toBeDefined();
});

test("the download has all of them, newest first, and can be saved again", async () => {
  rows = Array.from({ length: 320 }, (_, n) => row(n));
  await open();
  await press("Download");
  expect(clicked).toHaveBeenCalledTimes(1);
  const link = clicked.mock.calls[0]?.[0];
  expect(link?.download).toBe("enquiries-2026-12-24.csv");
  expect(files[0]?.type).toBe("text/csv;charset=utf-8");
  vi.useRealTimers();
  const lines = (await text(files[0])).split("\r\n");
  expect(lines[0]?.startsWith('\ufeff"Date"')).toBe(true);
  expect(lines.slice(1, -1).map((line) => line.split('","')[1])).toEqual(
    rows.map(({ name }) => name),
  );
  expect(lines[1]).toContain(agreed);
  expect(screen.getByText(/^Your file is ready, with 320 enquiries/)).toBeDefined();
  const again = screen.getByRole("link", { name: "Save it again" });
  expect(again.getAttribute("href")).toBe("blob:1");
  expect(again.getAttribute("download")).toBe("enquiries-2026-12-24.csv");
});

test("an enquiry that comes or goes while the file is made leaves no other one out", async () => {
  rows = Array.from({ length: 250 }, (_, n) => row(n + 1));
  const before = rows;
  await open();
  let parts = 0;
  asked.mockImplementation((kind) => {
    if (kind !== "file" || ++parts !== 2) return;
    // The first part had the smallest ids: the oldest here. One of them goes, and a new one comes.
    rows = [row(0), ...rows.filter(({ name }) => name !== "Visitor 250")];
  });
  await press("Download");
  vi.useRealTimers();
  const names = (await text(files[0]))
    .split("\r\n")
    .slice(1, -1)
    .map((line) => line.split('","')[1]);
  expect(names).toEqual(["Visitor 0", ...before.map(({ name }) => name)]);
});

test("a download that fails gives no half file, and can be tried again", async () => {
  rows = Array.from({ length: 150 }, (_, n) => row(n));
  await open();
  let parts = 0;
  asked.mockImplementation((kind) => {
    if (kind === "file" && ++parts === 2) broken = ["file"];
  });
  await press("Download");
  expect(screen.getByRole("alert").textContent).toMatch(/^We couldn't make your file/);
  expect(files).toHaveLength(0);
  asked.mockReset();
  broken = [];
  await press("Download");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(files).toHaveLength(1);
});
