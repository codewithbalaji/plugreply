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

beforeAll(() => {
  // jsdom doesn't have these.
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

const pass = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));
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
