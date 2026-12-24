import { createRequire } from "node:module";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { OwnerGate } from "../../../../components/Owner";
import { answers, getSession, type Query, step } from "../../../../test/fake-db";
import Look from "../../(menu)/bot/look/page";
import SetupLook from "./page";

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/app/setup/look",
}));
const router = { replace: vi.fn(), push: vi.fn() };
vi.mock("../../../../lib/supabase", () => import("../../../../test/fake-db"));

const website_url = "https://www.kaveri.example";
/** As POST /api/bots makes it. */
const start = { name: "kaveri.example Help", store_name: "kaveri.example" };
/** As name_business in the database changes them, once learning has read the first page. */
const found = { name: "Kaveri Crafts Help", store_name: "Kaveri Crafts" };
type Row = { name: string; store_name: string; look: unknown };
let row: Row & { updated_at: string };
const change = (values: Partial<Row>) => {
  row = { ...row, ...values, updated_at: `${row.updated_at}+` };
};
let bots: number;
let learned: number;
const read = vi.fn<() => object | undefined>();
const update = vi.fn<(query: Query) => object>();

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  bots = 1;
  learned = 0;
  row = { ...start, look: {}, updated_at: "1" };
  const user = { email: "priya@example.com" };
  getSession.mockResolvedValue({ data: { session: { user, access_token: "mine" } } });
  read.mockImplementation(() => row);
  update.mockImplementation((query) => {
    const seen = query.steps.find(([name, by]) => name === "eq" && by === "updated_at")?.[2];
    if (seen !== row.updated_at) return { data: [] };
    change((step(query, "update") as [Row])[0]);
    return { data: [{ ...row, website_url }] };
  });
  answers.sources = () => ({ count: learned });
  answers.bots = (query) => {
    if (step(query, "update")) return update(query);
    if (step(query, "single")) {
      const data = read();
      const accounts = { plans: { show_powered_by: true, max_ai_a_day: 77 } };
      return data ? { data: { ...data, website_url, accounts } } : { error: {} };
    }
    const rest = { website_url, public_key: "pk_1", confirmed_url: website_url };
    return { data: Array(bots).fill({ id: "bot-1", ...row, ...rest }) };
  };
});
afterEach(() => {
  vi.useRealTimers();
});

const show = (page = <SetupLook />) => render(<OwnerGate>{page}</OwnerGate>);
const nextButton = () => screen.getByRole<HTMLButtonElement>("button", { name: /^Next/ });
const open = async () => {
  show();
  await screen.findByRole("button", { name: "Next: add to your website" });
};
const box = (name: string) => screen.getByRole<HTMLInputElement>("textbox", { name });
const type = (name: string, value: string) => fireEvent.change(box(name), { target: { value } });
const pick = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
const press = () => fireEvent.click(nextButton());
/** Long enough for the form to ask again. */
const pass = () => act(() => vi.advanceTimersByTimeAsync(5000));
const wentOn = () =>
  waitFor(() => expect(router.push).toHaveBeenCalledExactlyOnceWith("/app/setup/install"));
const alert = async () => (await screen.findByRole("alert")).textContent;

/** The names in the chat that the preview shows. The mark is made of the second. */
async function preview() {
  const page = screen.getByTitle<HTMLIFrameElement>("Preview of your chat").contentWindow as Window;
  const told = vi.spyOn(page, "postMessage").mockImplementation(() => {});
  await act(async () => {
    const init = { data: { type: "pr:hello", v: 1 }, origin: "https://chat.test", source: page };
    window.dispatchEvent(new MessageEvent("message", init));
  });
  return () => {
    const { name, storeName } = told.mock.lastCall?.[0].config ?? {};
    return [name, storeName];
  };
}

test("the shorter form is filled in, and says that it can all be changed later", async () => {
  await open();
  expect(screen.getByRole("heading", { name: "Make it yours" })).toBeDefined();
  const groups = screen.getAllByRole("group", { name: /./ });
  expect(groups.map((one) => one.querySelector("legend")?.textContent)).toEqual([
    "Design",
    "Colour",
  ]);
  const boxes = screen.getAllByRole<HTMLInputElement>("textbox");
  expect(boxes.map(({ name, value }) => [name, value])).toEqual([
    ["name", "kaveri.example Help"],
    ["welcome", "Hi! How can I help you?"],
  ]);
  expect(screen.getByText(/hasn't learned anything yet, so it can't answer/)).toBeDefined();
  expect(screen.getByText(/change all of this later: open Your bot, then Look/)).toBeDefined();
  expect(screen.queryByText(/Not saved yet/)).toBeNull();
});

test("Next with nothing changed goes on and saves nothing", async () => {
  await open();
  press();
  await wentOn();
  expect(read).toHaveBeenCalledOnce(); // only when the screen opened
  expect(update).not.toHaveBeenCalled();
});

test("Next saves what changed, then goes on, and can't be pressed twice", async () => {
  await open();
  type("Bot name", "Asha");
  pick("Pink");
  expect(screen.getByText("Not saved yet. Pressing Next saves it.")).toBeDefined();
  press();
  const button = screen.getByRole("button", { name: "Saving…" });
  expect(button.closest("fieldset")?.disabled).toBe(true);
  expect(router.push).not.toHaveBeenCalled();
  await wentOn();
  expect(screen.getByRole("button", { name: "Saving…" }).closest("fieldset")?.disabled).toBe(true);
  expect(row).toMatchObject({ name: "Asha", store_name: "kaveri.example" });

  // Coming back shows it, and so does Your bot, Look.
  for (const page of [<SetupLook key="setup" />, <Look key="look" />]) {
    cleanup();
    show(page);
    await waitFor(() => expect(box("Bot name").value).toBe("Asha"));
    expect(screen.getByRole<HTMLInputElement>("radio", { name: "Pink" }).checked).toBe(true);
  }
});

test("what the shorter form doesn't show stays exactly as it was saved, also odd values", async () => {
  const kept = {
    position: "top",
    suggestions: ["x".repeat(61)],
    buttonText: 7,
    theme: "dark",
    logoUrl: "https://files.test/a.png",
    later: { a: [1] },
  };
  change({ store_name: " ", look: kept });
  await open();
  pick("Blue");
  press();
  await wentOn();
  expect(row.store_name).toBe(" ");
  expect(row.look).toEqual({
    ...kept,
    color: "#1D4ED8",
    welcome: "Hi! How can I help you?",
    design: "classic",
  });
});

test("Skip goes on without saving, also after a change", async () => {
  await open();
  type("Bot name", "Asha");
  const skip = screen.getByRole("link", { name: "Skip this step" });
  expect(skip.getAttribute("href")).toBe("/app/setup/install");
  fireEvent.click(skip);
  expect(update).not.toHaveBeenCalled();
});

test("an owner who left while it was saving isn't pulled back", async () => {
  await open();
  type("Bot name", "Asha");
  press();
  cleanup();
  await waitFor(() => expect(row.name).toBe("Asha"));
  await pass();
  expect(router.push).not.toHaveBeenCalled();
});

test("a wrong box says why, and a save that fails says so: both stay here with what was typed", async () => {
  await open();
  type("Bot name", " ");
  press();
  expect(document.activeElement).toBe(
    screen.getByRole("textbox", { name: "Bot name", description: "Type something." }),
  );
  type("Bot name", "Asha");
  update.mockReturnValueOnce({ error: {} });
  press();
  expect(await alert()).toBe("We couldn't save this. Check your internet and try again.");
  expect(box("Bot name").value).toBe("Asha");
  expect(router.push).not.toHaveBeenCalled();
  press();
  await wentOn();
  expect(row.name).toBe("Asha");
});

test("when the form can't load, the owner can still go on", async () => {
  read.mockReturnValue(undefined);
  show();
  expect(await alert()).toMatch(/^We couldn't load this/);
  expect(screen.getByRole("link", { name: "Skip this step" })).toBeDefined();
  expect(screen.getByRole("button", { name: "Try again" })).toBeDefined();
});

test("the business's name arrives while the form is open: it shows by itself, and nothing is unsaved", async () => {
  await open();
  const names = await preview();
  expect(names()).toEqual([start.name, start.store_name]);
  change(found);
  await pass();
  expect(box("Bot name").value).toBe("Kaveri Crafts Help");
  expect(names()).toEqual([found.name, found.store_name]);
  expect(screen.queryByText(/Not saved yet/)).toBeNull();
  press();
  await wentOn();
  expect(update).not.toHaveBeenCalled();
});

test("the name arrives after the owner typed: theirs stays, and is saved over ours", async () => {
  await open();
  const names = await preview();
  type("Bot name", "Asha");
  pick("Pink");
  change(found);
  await pass();
  expect(box("Bot name").value).toBe("Asha");
  expect(names()).toEqual(["Asha", "Kaveri Crafts"]); // the mark has the right letters
  press();
  await wentOn();
  expect(row).toMatchObject({ name: "Asha", store_name: "Kaveri Crafts" });
});

test("the same when Next is pressed before the form has seen the new name", async () => {
  await open();
  type("Bot name", "Asha");
  change(found);
  press();
  await wentOn();
  expect(row).toMatchObject({ name: "Asha", store_name: "Kaveri Crafts" });
});

test("the name doesn't change in a box that the owner is in, only when they leave it", async () => {
  await open();
  act(() => box("Bot name").focus());
  change(found);
  learned = 1; // so nobody asks again
  await pass();
  await pass();
  expect(box("Bot name").value).toBe(start.name);
  act(() => box("Welcome words").focus());
  expect(box("Bot name").value).toBe(found.name);
});

test("a save whose answer got lost, and then the name arrives: nobody else did anything", async () => {
  await open();
  type("Bot name", "Asha");
  update.mockImplementationOnce((query) => {
    change((step(query, "update") as [Row])[0]);
    return { error: {} };
  });
  press();
  await alert();
  change({ store_name: found.store_name }); // the bot's name isn't ours any more, so only this one
  press();
  await wentOn();
  expect(row).toMatchObject({ name: "Asha", store_name: "Kaveri Crafts" });
});

test.each([
  ["the bot's name", { name: "Theirs" }],
  ["both names", { name: "Theirs", store_name: "Kaveri Crafts" }],
  ["a name like ours without the business's", { name: "Kaveri Crafts Help" }],
  ["the look with our names", { ...found, look: { color: "#1D4ED8" } }],
])("another tab saved %s: the owner's name doesn't overwrite it", async (_, theirs) => {
  await open();
  type("Bot name", "Asha");
  change(theirs);
  const before = row;
  await pass();
  press();
  expect(await alert()).toMatch(/^This was changed somewhere else, so yours isn't saved/);
  expect(row).toBe(before);
  expect(box("Bot name").value).toBe("Asha");
  expect(router.push).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Show what is saved now" }));
  expect(box("Bot name").value).toBe(before.name);
  press();
  await wentOn();
});

test("another tab saved after learning gave the names: that isn't ours to overwrite", async () => {
  await open();
  type("Bot name", "Asha");
  change(found);
  await pass();
  change({ name: "Theirs" });
  press();
  expect(await alert()).toMatch(/^This was changed somewhere else/);
  expect(row.name).toBe("Theirs");
});

test("without a bot it leads to the start of setup, and signed out to sign-in", async () => {
  bots = 0;
  show();
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/app/setup"));
  cleanup();
  getSession.mockResolvedValue({ data: { session: null } });
  show();
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/signin"));
  expect(screen.queryByText("Make it yours")).toBeNull();
});

test("nothing for axe to complain about, also with a wrong box", async () => {
  // axe-core comes with the browser tests' @axe-core/playwright.
  const near = createRequire(createRequire(import.meta.url).resolve("@axe-core/playwright"));
  type Found = { violations: { id: string; nodes: { html: string }[] }[] };
  const axe: { run(page: Element, options: object): Promise<Found> } = near("axe-core");
  await open();
  type("Bot name", "");
  press();
  vi.useRealTimers();
  const rules = { "color-contrast": { enabled: false } }; // jsdom draws nothing
  const { violations } = await axe.run(document.body, { rules, iframes: false });
  expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);
});
