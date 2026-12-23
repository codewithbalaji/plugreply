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
const ago = (seconds: number) => new Date(Date.now() - seconds * 1000).toISOString();
const row = (id: string, more: Partial<Record<string, string | null>> = {}) => ({
  id,
  title: `PDF ${id}`,
  status: "learned",
  status_reason: null as string | null,
  updated_at: ago(600),
  ...more,
});
let rows: ReturnType<typeof row>[];
let max: number;
const list = vi.fn<(query: Query) => object>();
const used = vi.fn<(query: Query) => object>();
const server = vi.fn<(method: string, path: string) => Response | Promise<Response>>();
const asked = () => server.mock.calls.map(([method, path]) => `${method} ${path}`);

/** The browser's upload, which a test moves by hand. */
class FakeUpload {
  static all: FakeUpload[] = [];
  status = 0;
  sent?: File;
  headers: Record<string, string> = {};
  address = "";
  upload: { onprogress?: (event: { loaded: number; total: number }) => void } = {};
  onload = () => {};
  onerror = () => {};
  onabort = () => {};
  constructor() {
    FakeUpload.all.push(this);
  }
  open(method: string, address: string) {
    this.address = `${method} ${address}`;
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  send(file: File) {
    this.sent = file;
  }
  abort() {
    this.onabort();
  }
}
const uploads = FakeUpload.all;
const upload = () => uploads.at(-1) as FakeUpload;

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
  uploads.length = 0;
  rows = [];
  max = 2;
  getSession.mockResolvedValue({ data: { session: { user: { email: "priya@example.com" } } } });
  const bot = { id: "bot-1", name: "A Help", store_name: "a.in", website_url: "https://a.in" };
  answers.bots = () => ({ data: [bot] });
  answers.jobs = () => ({ data: [] });
  answers.accounts = () => ({ data: { plans: { max_pages: 50, max_faqs: 50, max_pdfs: max } } });
  answers.sources = (query) => {
    if (!query.steps.some((s) => s[1] === "type" && s[2] === "pdf")) return { data: [], count: 0 };
    return step(query, "range") ? list(query) : used(query);
  };
  list.mockImplementation((query) => {
    const [from, to] = step(query, "range") as [number, number];
    return { data: rows.slice(from, to + 1), count: rows.length };
  });
  used.mockImplementation(() => ({ count: rows.length }));
  server.mockImplementation((_, path) => {
    if (path !== "/api/uploads/pdf") return Response.json({});
    rows.unshift(row("new", { status: "pending", status_reason: "uploading", updated_at: ago(0) }));
    return Response.json({ sourceId: "new", uploadUrl: "https://files.test/new?token=t" });
  });
  vi.stubGlobal("fetch", (path: string, init: RequestInit) => server(String(init.method), path));
  vi.stubGlobal("XMLHttpRequest", FakeUpload);
});
afterEach(() => vi.useRealTimers());

/** Lets answers arrive, and time pass. */
async function pass(ms = 0) {
  for (let left = ms; left > 1000; left -= 1000) await act(() => vi.advanceTimersByTimeAsync(1000));
  await act(() => vi.advanceTimersByTimeAsync(ms % 1000 || Math.min(ms, 1000)));
}
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const press = async (name: string) => {
  fireEvent.click(button(name));
  await pass();
};
const tab = async (name: string) => {
  fireEvent.click(screen.getByRole("tab", { name }));
  await pass();
};
async function open() {
  render(
    <OwnerGate>
      <Knows />
    </OwnerGate>,
  );
  await pass();
  await tab("PDFs");
}
const pdf = (name = "Price list.pdf", size = 1000, type = "application/pdf") => {
  const file = new File(["%PDF-"], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
};
const choose = async (file: File) => {
  fireEvent.change(screen.getByLabelText("Choose a PDF"), { target: { files: [file] } });
  await pass();
};
const arrive = async (status = 200) => {
  upload().status = status;
  await act(async () => upload().onload());
  await pass();
};
const finish = "POST /api/sources/new/learn";

test("a PDF goes straight to where files are kept, and is learned", async () => {
  await open();
  expect(screen.getByText("No PDFs yet")).toBeDefined();
  const file = pdf();
  await choose(file);
  expect(upload()).toMatchObject({
    address: "PUT https://files.test/new?token=t",
    headers: { "Content-Type": "application/pdf" },
    sent: file,
  });
  expect(asked()).toEqual(["POST /api/uploads/pdf"]);
  expect(button("Upload a PDF").disabled).toBe(true); // one at a time

  await act(async () => upload().upload.onprogress?.({ loaded: 415, total: 1000 }));
  expect(screen.getByText(/^Uploading: 41%/)).toBeDefined();
  expect(screen.getByRole("progressbar").getAttribute("value")).toBe("41");
  expect(screen.queryByText("PDF new")).toBeNull(); // the card shows it, so the list doesn't

  // The bot reads it only when all of it is there.
  rows = [row("new", { status: "pending", updated_at: ago(0) })];
  await arrive();
  expect(asked()).toEqual(["POST /api/uploads/pdf", finish]);
  expect(screen.queryByRole("progressbar")).toBeNull();
  expect(screen.getByText("Your bot is reading it.")).toBeDefined();

  rows = [row("new")];
  await pass(3000);
  expect(screen.getByText("Learned")).toBeDefined();
  expect(screen.getByText("1 of the 2 PDFs in your plan")).toBeDefined();
  const loads = list.mock.calls.length;
  await pass(60_000);
  expect(list.mock.calls.length).toBe(loads);
});

test("an upload goes on while the owner looks at another tab", async () => {
  await open();
  await choose(pdf());
  await tab("Answers");
  await act(async () => upload().upload.onprogress?.({ loaded: 1, total: 2 }));
  await tab("PDFs");
  expect(screen.getByText(/^Uploading: 50%/)).toBeDefined();
  await tab("Pages");
  await arrive();
  expect(asked().at(-1)).toBe(finish);
});

test("without internet the upload gives its place back, and can start again with the same file", async () => {
  await open();
  await choose(pdf());
  rows = [];
  await act(async () => upload().onerror());
  await pass();
  expect(asked().at(-1)).toBe("DELETE /api/sources/new");
  expect(screen.getByRole("alert").textContent).toMatch(/didn't finish. Check your internet/);
  await press("Try again");
  expect(uploads).toHaveLength(2);
  expect(asked().filter((call) => call.startsWith("DELETE"))).toHaveLength(1);
  await arrive();
  expect(asked().at(-1)).toBe(finish);
});

test("when it couldn't give its place back either, that comes first the next time", async () => {
  await open();
  await choose(pdf());
  server.mockRejectedValueOnce(new TypeError("offline"));
  await act(async () => upload().onerror());
  await pass();
  server.mockClear();
  await press("Try again");
  expect(asked()).toEqual(["DELETE /api/sources/new", "POST /api/uploads/pdf"]);
});

test("a refused upload is not finished, and one that stands still for a minute stops", async () => {
  await open();
  await choose(pdf());
  await arrive(400);
  expect(screen.getByRole("alert").textContent).toMatch(/didn't finish/);
  await press("Try again");
  await pass(50_000);
  await act(async () => upload().upload.onprogress?.({ loaded: 1, total: 100 }));
  await pass(50_000);
  expect(screen.queryByRole("alert")).toBeNull(); // slow is fine
  await pass(11_000);
  expect(screen.getByRole("alert").textContent).toMatch(/didn't finish/);
  expect(asked()).not.toContain(finish);
});

test("when only the last step fails, the file isn't sent again", async () => {
  await open();
  await choose(pdf());
  server.mockRejectedValueOnce(new TypeError("offline"));
  await arrive();
  expect(screen.getByRole("alert").textContent).toMatch(/Check your internet/);
  await press("Try again");
  expect(uploads).toHaveLength(1);
  expect(asked().filter((call) => call === finish)).toHaveLength(2);
  expect(screen.queryByRole("alert")).toBeNull();
});

test("a file that is too big or no PDF is refused before anything is sent", async () => {
  await open();
  await choose(pdf("big.pdf", 10 * 1024 * 1024 + 1));
  expect(screen.getByRole("alert").textContent).toMatch(/too big. Choose one of 10 MB or less/);
  await choose(pdf("photo.jpg", 10, "image/jpeg"));
  expect(screen.getByRole("alert").textContent).toMatch(/isn't a PDF/);
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  expect(server).not.toHaveBeenCalled();
  await choose(pdf("Menu.PDF", 10, "")); // some phones don't say what a file is
  expect(uploads).toHaveLength(1);
});

test("a full plan is said before anyone chooses a file, and by the server too", async () => {
  rows = [row("1"), row("2")];
  await open();
  expect(button("Upload a PDF").disabled).toBe(true);
  expect(screen.getByText("Your plan is full. Remove a PDF to add a new one.")).toBeDefined();
  // An upload that can't finish any more doesn't count.
  const { steps } = used.mock.calls[0]?.[0] ?? { steps: [] };
  expect(steps.find(([name]) => name === "or")?.[1]).toBe(
    'status_reason.is.null,status_reason.neq.uploading,created_at.gt."2026-12-23T08:00:00.000Z"',
  );
  expect(steps).toContainEqual(["eq", "type", "pdf"]);
  expect(steps).not.toContainEqual(["eq", "bot_id", "bot-1"]); // the plan counts all the owner's bots
});

test("what the server says about an upload is shown", async () => {
  await open();
  const message = "Your plan is full. Remove a PDF to add a new one.";
  server.mockResolvedValueOnce(Response.json({ error: { message } }, { status: 409 }));
  await choose(pdf());
  expect(screen.getByRole("alert").textContent).toBe(message);
  expect(uploads).toHaveLength(0);
});

test.each([
  [["learned", "cut_short"], "Learned", /only the first part/, false],
  [["failed", "not_uploaded"], "Not finished", /Remove it and upload the PDF again/, false],
  [["failed", "not_a_pdf"], "Couldn't read", /This file isn't a PDF\./, false],
  [["failed", "locked"], "Couldn't read", /has a password/, false],
  [["failed", "no_text"], "Couldn't read", /We couldn't read text in this PDF/, false],
  [["failed", "unreadable"], "Couldn't read", /couldn't open this PDF/, true],
  [["failed", "daily_limit"], "Couldn't read", /try again tomorrow/, true],
  [["failed", "stopped"], "Couldn't read", /Something went wrong/, true],
  [["failed", "a_new_reason"], "Couldn't read", /Something went wrong/, true],
] as const)("a PDF that is %s says what happened", async ([status, reason], badge, help, again) => {
  rows = [row("1", { status, status_reason: reason })];
  await open();
  const item = within(screen.getByRole("listitem"));
  expect(item.getByText(badge)).toBeDefined();
  expect(item.getByText(help)).toBeDefined();
  expect(!!item.queryByRole("button", { name: "Try again: PDF 1" })).toBe(again);
  expect(item.getByRole("button", { name: "Remove PDF 1" })).toBeDefined();
});

test("an upload on another screen is followed, and after a while it counts as not finished", async () => {
  rows = [row("1", { status: "pending", status_reason: "uploading", updated_at: ago(0) })];
  await open();
  expect(screen.getByText(/uploaded on another screen/)).toBeDefined();
  const loads = list.mock.calls.length;
  await pass(6000);
  expect(list.mock.calls.length).toBeGreaterThan(loads);
  await pass(15 * 60_000);
  expect(screen.getByText("Not finished")).toBeDefined();
  // Only the last step may have got lost, so trying again can help.
  await press("Try again: PDF 1");
  expect(asked()).toEqual(["POST /api/sources/1/learn"]);
});

test("a PDF that waits too long can be tried again", async () => {
  rows = [row("1", { status: "pending", updated_at: ago(0) })];
  await open();
  await pass(60_000);
  expect(screen.getByText("This is taking a bit longer.")).toBeDefined();
  expect(screen.queryByRole("button", { name: "Try again: PDF 1" })).toBeNull();
  await pass(61_000);
  await press("Try again: PDF 1");
  expect(asked()).toEqual(["POST /api/sources/1/learn"]);
});

test("a PDF is removed with its file, after asking", async () => {
  rows = [row("1", { title: "<b>Menu</b>" })];
  await open();
  await press("Remove <b>Menu</b>");
  expect(screen.getByText(/will forget “<b>Menu<\/b>”. We delete the file too./)).toBeDefined();
  rows = [];
  await press("Remove PDF");
  expect(asked()).toEqual(["DELETE /api/sources/1"]);
  expect(screen.getByText("No PDFs yet")).toBeDefined();
});

test("when the list can't load the owner can try again", async () => {
  list.mockReturnValueOnce({ error: {} });
  await open();
  expect(screen.getByRole("alert").textContent).toMatch(/couldn't load your PDFs/);
  await press("Try again");
  expect(screen.getByText("No PDFs yet")).toBeDefined();
});
