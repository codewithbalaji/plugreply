import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import AddToWebsite from "../app/app/(menu)/bot/install/page";
import Home from "../app/app/(menu)/page";
import SetupInstall from "../app/app/setup/install/page";
import { answers, getSession, type Query, step } from "../test/fake-db";
import { OwnerGate } from "./Owner";

let path = "/app/bot/install";
const router = { replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => path }));
vi.mock("../lib/supabase", () => import("../test/fake-db"));

const key = `pk_${"0a".repeat(18)}`;
const line = `<script src="https://chat.test/v1/loader.js" data-bot="${key}" async></script>`;
/** The bot's row. Like the real one, it gets a new updated_at with every change. */
const row = {
  id: "bot-1",
  name: "A Help",
  store_name: "A",
  website_url: "https://www.a.in",
  public_key: key,
  confirmed_url: "https://www.a.in",
  allowed_domains: ["a.in"],
  last_seen_at: null as string | null,
  updated_at: "1",
};
type Answer = { data?: unknown; error?: unknown };
const read = vi.fn<(query: Query) => Answer | Promise<Answer>>();
const update = vi.fn<(query: Query) => Answer | Promise<Answer>>();
const eq = (query: Query, column: string) =>
  query.steps.find(([name, by]) => name === "eq" && by === column)?.[2];
const jobs = vi.fn();
const writeText = vi.fn();
let hidden = false;

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ now: new Date("2026-12-24T11:00:00Z") });
  path = "/app/bot/install";
  hidden = false;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
  Object.assign(row, { allowed_domains: ["a.in"], last_seen_at: null, updated_at: "1" });
  getSession.mockResolvedValue({ data: { session: { user: { email: "priya@example.com" } } } });
  read.mockImplementation((query) =>
    eq(query, "id") === "bot-1" ? { data: { ...row } } : { error: {} },
  );
  update.mockImplementation((query) => {
    if (eq(query, "id") !== "bot-1" || eq(query, "updated_at") !== row.updated_at) {
      return { data: [] };
    }
    Object.assign(row, step(query, "update")?.[0], { updated_at: `${row.updated_at}+` });
    return { data: [{ id: "bot-1" }] };
  });
  answers.bots = (query) => {
    if (step(query, "update")) return update(query);
    return step(query, "single") ? read(query) : { data: [row] };
  };
  answers.jobs = jobs.mockReturnValue({ data: [] });
  answers.sources = () => ({ data: [], count: 0 });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Lets answers arrive, and time pass. */
const pass = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));
async function open(page = <AddToWebsite />) {
  render(<OwnerGate>{page}</OwnerGate>);
  await pass();
}
const press = async (name: string | RegExp) => {
  fireEvent.click(screen.getByRole("button", { name }));
  await pass();
};
const choose = (name: "Somebody else" | "I do it myself") =>
  fireEvent.click(screen.getByRole("radio", { name: new RegExp(`^${name}`) }));
const heading = (name: string) => screen.queryByRole("heading", { name });
const addresses = () => {
  const card = screen.getByRole("heading", { name: "Website addresses" }).parentElement;
  return within(card as HTMLElement)
    .getAllByRole("listitem")
    .map((item) => item.textContent);
};
const add = async (website: string) => {
  const box = screen.getByRole("textbox", { name: "Another website address" });
  fireEvent.change(box, { target: { value: website } });
  await press("Add address");
};
const checks = () => screen.queryByText("Still nothing? Please check:");
const link = (name: string) => screen.getByRole("link", { name }).getAttribute("href") ?? "";

test("the line has our chat address and the bot's key, and goes to the clipboard as it is", async () => {
  await open();
  choose("I do it myself");
  expect(screen.getByText(line)).toBeDefined();
  await press("Copy the line");
  expect(writeText).toHaveBeenCalledWith(line);
  expect(screen.getByText("Copied. Now paste it into your website.")).toBeDefined();
});

test("when a browser refuses to copy, the line is selected and the owner is told", async () => {
  writeText.mockRejectedValue(new Error("no"));
  await open();
  choose("I do it myself");
  await press("Copy the line");
  expect(screen.getByText(/^We couldn't copy it/)).toBeDefined();
  expect(getSelection()?.toString()).toBe(line);
});

test("each kind of website has its own steps", async () => {
  await open();
  choose("I do it myself");
  expect(screen.getByText("theme.liquid")).toBeDefined();
  fireEvent.click(screen.getByRole("tab", { name: "WordPress" }));
  expect(screen.getByText("WPCode")).toBeDefined();
  expect(
    screen.getByText(/Can't change the box\? Ask the person who manages your website\./),
  ).toBeDefined();
  expect(screen.queryByText("theme.liquid")).toBeNull();
  fireEvent.click(screen.getByRole("tab", { name: "Other" }));
  for (const place of [/^Wix/, /^Squarespace/, /^Webflow/, /^Google Sites/, /^Instagram/]) {
    expect(screen.getByText(place)).toBeDefined();
  }
  expect(screen.getByText(/strict safety rules/)).toBeDefined();
});

test("the screen changes to Live by itself, and then stops asking", async () => {
  await open();
  expect(heading("We haven't seen your button yet")).not.toBeNull();
  expect(link("Open my website")).toBe("https://www.a.in");
  row.last_seen_at = "2026-12-24T11:00:03Z";
  await pass(5000);
  expect(heading("Live on a.in")).not.toBeNull();
  expect(heading("We haven't seen your button yet")).toBeNull();
  const asked = read.mock.calls.length;
  await pass(60_000);
  expect(read).toHaveBeenCalledTimes(asked);
});

test("a tab that nobody looks at doesn't ask, and catches up when it is opened", async () => {
  await open();
  hidden = true;
  row.last_seen_at = "2026-12-24T11:00:03Z";
  const asked = read.mock.calls.length;
  await pass(60_000);
  expect(read).toHaveBeenCalledTimes(asked);
  hidden = false;
  await pass(5000);
  expect(heading("Live on a.in")).not.toBeNull();
});

test("after 2 minutes the owner gets a list to check, and copying starts them again", async () => {
  await open();
  choose("I do it myself");
  await pass(100_000);
  await press("Copy the line");
  await pass(119_000);
  expect(checks()).toBeNull();
  await pass(1000);
  expect(checks()).not.toBeNull();
  expect(screen.getByText("Is this the right address: a.in?")).toBeDefined();
  row.last_seen_at = "2026-12-24T11:05:00Z";
  await pass(5000);
  expect(checks()).toBeNull();
});

test("a moment without internet changes nothing on screen, and a longer one can be tried again", async () => {
  read.mockReturnValueOnce({ error: {} });
  await open();
  expect(screen.getByRole("alert").textContent).toMatch(/^We couldn't load this/);
  await press("Try again");
  expect(heading("We haven't seen your button yet")).not.toBeNull();
  read.mockReturnValueOnce({ error: {} });
  row.last_seen_at = "2026-12-24T11:00:03Z";
  await pass(5000);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(heading("We haven't seen your button yet")).not.toBeNull();
  await pass(5000);
  expect(heading("Live on a.in")).not.toBeNull();
});

test("the message for the developer has the line, the addresses and what to allow", async () => {
  row.allowed_domains = ["a.in", "blog.a.in"];
  await open();
  choose("Somebody else");
  const whatsapp = new URL(link("Send on WhatsApp"));
  expect(whatsapp.origin + whatsapp.pathname).toBe("https://wa.me/");
  const text = whatsapp.searchParams.get("text") ?? "";
  expect(text).toContain(`\n${line}\n`);
  expect(text).toContain("add https://chat.test to script-src, connect-src and frame-src");
  expect(text).toContain("put the nonce on our line too");
  expect(text).toContain('add data-bottom="96" to our line');
  expect(text).toContain("only on a.in, blog.a.in, with or without www");
  const email = link("Send by email");
  expect(email).toMatch(/^mailto:\?subject=/);
  const body = new URLSearchParams(email.split("?")[1]).get("body");
  expect(body).toBe(text.replaceAll("\n", "\r\n"));
});

test("an address is saved as its bare name, on top of what another tab saved", async () => {
  await open();
  row.allowed_domains = ["a.in", "b.in"]; // another tab
  row.updated_at = "2";
  await add(" https://WWW.Shop.A.in/sarees?x=1 ");
  expect(update.mock.lastCall && step(update.mock.lastCall[0], "update")).toEqual([
    { allowed_domains: ["a.in", "b.in", "shop.a.in"] },
  ]);
  expect(addresses()).toEqual(["a.in", "b.in", "shop.a.in"]);
  expect(screen.getByText(/^Added shop.a.in/)).toBeDefined();
  // Three is all, so there is no box for more.
  expect(screen.getByText(/^3 of 3 addresses. Remove one/)).toBeDefined();
  expect(screen.queryByRole("textbox")).toBeNull();
});

test("a fourth address that this tab didn't expect is refused", async () => {
  await open();
  row.allowed_domains = ["a.in", "b.in", "c.in"]; // another tab
  await add("d.in");
  expect(update).not.toHaveBeenCalled();
  expect(screen.getByRole("alert").textContent).toBe("You can add up to 3 website addresses.");
  expect(addresses()).toEqual(["a.in", "b.in", "c.in"]);
});

test.each([
  ["my shop", "Enter a website like yourbusiness.in"],
  ["priya@gmail.com", "Enter a website like yourbusiness.in"],
  ["sites.google.com/view/priya", /doesn't work on websites made with Google Sites/],
])("%s isn't an address for the button", async (typed, words) => {
  await open();
  await add(typed);
  expect(screen.getByRole("alert").textContent).toMatch(words);
  expect(update).not.toHaveBeenCalled();
});

test("an address that is on the list isn't added twice, and a double press saves once", async () => {
  await open();
  await add("www.a.in/contact");
  expect(screen.getByText("a.in is already on your list.")).toBeDefined();
  expect(update).not.toHaveBeenCalled();
  const box = screen.getByRole("textbox", { name: "Another website address" });
  fireEvent.change(box, { target: { value: "b.in" } });
  const button = screen.getByRole("button", { name: "Add address" });
  fireEvent.click(button);
  fireEvent.click(button);
  await pass();
  expect(update).toHaveBeenCalledTimes(1);
});

test("the last address can't be removed, and after another one goes the button has to be seen again", async () => {
  row.allowed_domains = ["a.in", "b.in"];
  row.last_seen_at = "2026-12-24T10:00:00Z";
  await open();
  expect(heading("Live on your website")).not.toBeNull(); // we don't know on which of the two
  update.mockImplementationOnce((query) => {
    Object.assign(row, step(query, "update")?.[0], { last_seen_at: null }); // as the database does
    return { data: [{ id: "bot-1" }] };
  });
  await press("Remove b.in");
  expect(addresses()).toEqual(["a.in"]);
  expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull();
  expect(screen.getByText(/Your bot needs at least one\./)).toBeDefined();
  expect(heading("We haven't seen your button yet")).not.toBeNull();
});

test("a double press on Remove saves once", async () => {
  row.allowed_domains = ["a.in", "b.in"];
  await open();
  const button = screen.getByRole("button", { name: "Remove b.in" });
  fireEvent.click(button);
  fireEvent.click(button);
  await pass();
  expect(update).toHaveBeenCalledTimes(1);
  expect(addresses()).toEqual(["a.in"]);
});

test("an address from before our rules isn't in the way of a good one", async () => {
  row.allowed_domains = ["priya.wixsite.com"];
  await open();
  await add("b.in");
  expect(addresses()).toEqual(["priya.wixsite.com", "b.in"]);
});

test("where the button can't work, the screen says why and gives no steps", async () => {
  const job = { status: "failed", error: "free_wix", updated_at: "2026-12-24T10:00:00Z" };
  jobs.mockReturnValue({ data: [job] });
  await open();
  expect(screen.getByText(/doesn't work on free Wix websites/)).toBeDefined();
  expect(screen.getByRole("button", { name: "Change the address" })).toBeDefined();
  expect(screen.queryByText(line)).toBeNull();
  expect(screen.queryByRole("tab")).toBeNull();
  expect(screen.queryByRole("radio")).toBeNull();
  expect(addresses()).toEqual(["a.in"]); // a full list can be made shorter
});

test("another tab removed the other address, so this one stays", async () => {
  row.allowed_domains = ["a.in", "b.in"];
  await open();
  row.allowed_domains = ["a.in"];
  await press("Remove a.in");
  expect(update).not.toHaveBeenCalled();
  expect(screen.getByRole("alert").textContent).toBe(
    "Your bot needs at least one website address.",
  );
});

test("when the bot changed while saving, nothing is overwritten and the owner can try again", async () => {
  await open();
  read.mockImplementationOnce(() => {
    const data = { ...row };
    row.updated_at = "9";
    return { data };
  });
  await add("b.in");
  expect(screen.getByRole("alert").textContent).toBe("We couldn't save this. Please try again.");
  expect(addresses()).toEqual(["a.in"]);
  await press("Add address"); // what was typed is still there
  expect(addresses()).toEqual(["a.in", "b.in"]);
});

test("who takes care of the website comes first, and each answer shows only its own steps", async () => {
  await open();
  const group = screen.getByRole("group", { name: "Who takes care of your website?" });
  const radios = within(group).getAllByRole<HTMLInputElement>("radio");
  expect(radios.map(({ name, checked }) => [name, checked])).toEqual([
    ["person", false],
    ["person", false],
  ]);
  const shows = () => [
    screen.queryByText(line) !== null,
    screen.queryByRole("link", { name: "Send on WhatsApp" }) !== null,
  ];
  expect(shows()).toEqual([false, false]);
  choose("Somebody else");
  expect(shows()).toEqual([false, true]);
  expect(screen.queryByRole("tab")).toBeNull();
  choose("I do it myself");
  expect(shows()).toEqual([true, false]);
});

test("setup starts with only that question, and doesn't worry an owner who sends the message", async () => {
  path = "/app/setup/install";
  await open(<SetupInstall />);
  expect(screen.getByText("Step 3 of 3")).toBeDefined();
  const headings = () => screen.getAllByRole("heading", { level: 2 }).map((one) => one.textContent);
  expect(headings()).toEqual(["Who takes care of your website?"]);
  choose("Somebody else");
  await pass(180_000);
  expect(headings()).toEqual([
    "Who takes care of your website?",
    "Send them the steps",
    "Website addresses",
  ]);
  choose("I do it myself");
  expect(heading("We haven't seen your button yet")).not.toBeNull();
});

test("in setup without internet the owner can try again", async () => {
  path = "/app/setup/install";
  read.mockReturnValueOnce({ error: {} });
  await open(<SetupInstall />);
  await press("Try again");
  expect(screen.queryByRole("alert")).toBeNull();
  choose("Somebody else");
  expect(link("Send on WhatsApp")).toContain("https://wa.me/");
});

test("in setup the owner can do it later, and once it is live they go on to Home", async () => {
  path = "/app/setup/install";
  await open(<SetupInstall />);
  expect(link("I'll do it later")).toBe("/app");
  row.last_seen_at = "2026-12-24T11:00:03Z";
  await pass(5000);
  expect(link("Go to Home")).toBe("/app");
  expect(screen.queryByText("I'll do it later")).toBeNull();
});

test("Home asks to add the bot, and says so when it is live", async () => {
  path = "/app";
  await open(<Home />);
  expect(heading("Add your bot to your website")).not.toBeNull();
  expect(link("Add to your website")).toBe("/app/bot/install");
  row.last_seen_at = "2026-12-24T11:00:03Z";
  await pass(5000);
  expect(heading("Your bot is live")).not.toBeNull();
  expect(screen.getByText("Visitors can chat with it on a.in.")).toBeDefined();
  expect(screen.queryByText("Add to your website")).toBeNull();
});

test("Home doesn't ask for a button where it can't work", async () => {
  path = "/app";
  const job = { status: "failed", error: "google_site", updated_at: "2026-12-24T10:00:00Z" };
  jobs.mockReturnValue({ data: [job] });
  await open(<Home />);
  expect(screen.getByText(/doesn't work on websites made with Google Sites/)).toBeDefined();
  expect(heading("Add your bot to your website")).toBeNull();
});
