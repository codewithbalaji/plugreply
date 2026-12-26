import { createRequire } from "node:module";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { OwnerGate } from "../../../../components/Owner";
import { answers, getSession, type Query, settled, step } from "../../../../test/fake-db";
import Look from "../../(menu)/bot/look/page";
import YourBot from "../../(menu)/bot/page";
import SetupLook from "./page";

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/app/setup/look",
}));
const router = { replace: vi.fn(), push: vi.fn() };
vi.mock("../../../../lib/supabase", () => import("../../../../test/fake-db"));

let website_url: string;
/** As POST /api/bots makes it. */
const start = { name: "kaveri.example Help", store_name: "kaveri.example" };
/** As name_business in the database changes them, once learning has read the first page. */
const found = { name: "Kaveri Crafts Help", store_name: "Kaveri Crafts" };
type Row = { name: string; store_name: string; look: unknown; rules: unknown };
let row: Row & { updated_at: string };
const change = (values: Partial<Row>) => {
  row = { ...row, ...values, updated_at: `${row.updated_at}+` };
};
let bots: number;
let learned: number;
/** The run that is reading the website. */
let job: { status: string; total: number; done: number; error: string | null };
/** Learning has found the name, and then the pages. */
const find = () => {
  change(found);
  job.total = 40;
};
const read = vi.fn<() => object | undefined>();
const update = vi.fn<(query: Query) => object>();

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  bots = 1;
  learned = 0;
  website_url = "https://www.kaveri.example";
  job = { status: "running", total: 0, done: 0, error: null };
  row = { ...start, look: {}, rules: {}, updated_at: "1" };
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
  const rest = { skipped: 0, failed: 0, left_out: 0, updated_at: new Date().toISOString() };
  answers.jobs = () => ({ data: [{ ...job, ...rest }] });
  vi.stubGlobal("CSS", { supports: () => false }); // like Safari, see useSteady
  vi.stubGlobal("ResizeObserver", FakeObserver);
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
  vi.unstubAllGlobals();
});

/** jsdom draws nothing, so a test says when a box has another height. */
class FakeObserver {
  static tell: (entries: { target: Element }[]) => void;
  constructor(tell: typeof FakeObserver.tell) {
    FakeObserver.tell = tell;
  }
  observe() {}
  disconnect() {}
}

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

test("the shorter form has the name, an empty number and email, and the colour, and says what comes later", async () => {
  await open();
  expect(screen.getByRole("heading", { name: "Make it yours" })).toBeDefined();
  const groups = screen.getAllByRole("group", { name: /./ });
  expect(groups.map((one) => one.querySelector("legend")?.textContent)).toEqual([
    "How can visitors reach you?",
    "Colour",
  ]);
  const boxes = screen.getAllByRole<HTMLInputElement>("textbox");
  expect(boxes.map(({ name, value }) => [name, value])).toEqual([
    ["storeName", "kaveri.example"],
    ["whatsappNumber", ""],
    ["contactEmail", ""],
  ]);
  expect(screen.getByText(/hasn't learned anything yet, so it can't answer/)).toBeDefined();
  expect(screen.getByText(/You can change this later in Your bot/)).toBeDefined();
  expect(screen.getByText("Step 2 of 3")).toBeDefined();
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
  type("Business name", "Asha");
  pick("Pink");
  expect(screen.getByText("Not saved yet. Pressing Next saves it.")).toBeDefined();
  press();
  const button = screen.getByRole("button", { name: "Saving…" });
  expect(button.closest("fieldset")?.disabled).toBe(true);
  expect(router.push).not.toHaveBeenCalled();
  await wentOn();
  expect(screen.getByRole("button", { name: "Saving…" }).closest("fieldset")?.disabled).toBe(true);
  expect(row).toMatchObject({ name: "Asha Help", store_name: "Asha" });

  // Coming back shows it, and so does Your bot, Look.
  for (const page of [<SetupLook key="setup" />, <Look key="look" />]) {
    cleanup();
    show(page);
    await waitFor(() => expect(box("Business name").value).toBe("Asha"));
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
  change({ name: "Zari", look: kept });
  await open();
  pick("Blue");
  press();
  await wentOn();
  expect(row).toMatchObject({ name: "Zari", store_name: "kaveri.example", rules: {} });
  expect(row.look).toEqual({ ...kept, color: "#1D4ED8" });
});

test("Later goes on without saving, also after a change", async () => {
  await open();
  type("Business name", "Asha");
  const skip = screen.getByRole("link", { name: "Later" });
  expect(skip.getAttribute("href")).toBe("/app/setup/install");
  fireEvent.click(skip);
  expect(update).not.toHaveBeenCalled();
});

test("an owner who left while it was saving isn't pulled back", async () => {
  await open();
  type("Business name", "Asha");
  press();
  cleanup();
  await waitFor(() => expect(row.store_name).toBe("Asha"));
  await pass();
  expect(router.push).not.toHaveBeenCalled();
});

test("a wrong box says why, and a save that fails says so: both stay here with what was typed", async () => {
  await open();
  type("Business name", " ");
  press();
  expect(document.activeElement).toBe(
    screen.getByRole("textbox", { name: "Business name", description: "Type something." }),
  );
  type("Business name", "Asha");
  update.mockReturnValueOnce({ error: {} });
  press();
  expect(await alert()).toBe("We couldn't save this. Check your internet and try again.");
  expect(box("Business name").value).toBe("Asha");
  expect(router.push).not.toHaveBeenCalled();
  press();
  await wentOn();
  expect(row.name).toBe("Asha Help");
});

test("when the form can't load, the owner can still go on", async () => {
  read.mockReturnValue(undefined);
  show();
  expect(await alert()).toMatch(/^We couldn't load this/);
  expect(screen.getByRole("link", { name: "Later" })).toBeDefined();
  expect(screen.getByRole("button", { name: "Try again" })).toBeDefined();
});

test("the business's name arrives while the form is open: it shows by itself, and nothing is unsaved", async () => {
  await open();
  const names = await preview();
  expect(names()).toEqual([start.name, start.store_name]);
  find();
  await pass();
  expect(box("Business name").value).toBe("Kaveri Crafts");
  expect(names()).toEqual([found.name, found.store_name]);
  expect(screen.queryByText(/Not saved yet/)).toBeNull();
  press();
  await wentOn();
  expect(update).not.toHaveBeenCalled();
});

test("the name arrives after the owner typed: theirs stays, and is saved over ours", async () => {
  await open();
  const names = await preview();
  type("Business name", "Asha");
  pick("Pink");
  find();
  await pass();
  expect(box("Business name").value).toBe("Asha");
  expect(names()).toEqual(["Asha Help", "Asha"]);
  press();
  await wentOn();
  expect(row).toMatchObject({ name: "Asha Help", store_name: "Asha" });
});

test("the same when Next is pressed before the form has seen the new name", async () => {
  await open();
  type("Business name", "Asha");
  change(found);
  press();
  await wentOn();
  expect(row).toMatchObject({ name: "Asha Help", store_name: "Asha" });
});

test("the name doesn't change in a box that the owner is in, only when they leave it", async () => {
  await open();
  act(() => box("Business name").focus());
  find();
  await pass();
  await pass();
  expect(box("Business name").value).toBe(start.store_name);
  act(() => box("WhatsApp number").focus());
  expect(box("Business name").value).toBe(found.store_name);
});

test("a save whose answer got lost is still the owner's own work", async () => {
  await open();
  type("Business name", "Asha");
  update.mockImplementationOnce((query) => {
    change((step(query, "update") as [Row])[0]);
    return { error: {} };
  });
  press();
  await alert();
  press();
  await wentOn();
  expect(row).toMatchObject({ name: "Asha Help", store_name: "Asha" });
});

test.each([
  ["the bot's name", { name: "Theirs" }],
  ["both names", { name: "Theirs", store_name: "Kaveri Crafts" }],
  ["a name like ours without the business's", { name: "Kaveri Crafts Help" }],
  ["the look with our names", { ...found, look: { color: "#1D4ED8" } }],
])("another tab saved %s: the owner's name doesn't overwrite it", async (_, theirs) => {
  await open();
  type("Business name", "Asha");
  change(theirs);
  job.total = 40; // so the form asks for the names, and sees these
  const before = row;
  await pass();
  press();
  expect(await alert()).toMatch(/^This was changed somewhere else, so yours isn't saved/);
  expect(row).toBe(before);
  expect(box("Business name").value).toBe("Asha");
  expect(router.push).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Show what is saved now" }));
  expect(box("Business name").value).toBe(before.store_name);
  press();
  await wentOn();
});

test("another tab saved after learning gave the names: that isn't ours to overwrite", async () => {
  await open();
  type("Business name", "Asha");
  find();
  await pass();
  change({ name: "Theirs" });
  press();
  expect(await alert()).toMatch(/^This was changed somewhere else/);
  expect(row.name).toBe("Theirs");
});

test.each([
  ["both names", { name: "Asha", store_name: "Asha Silks" }],
  ["the business's name", { store_name: "Asha Silks" }],
  ["the bot's name", { name: "Asha" }],
])("the owner had chosen %s, so later ones aren't ours, also when they look so", async (_, own) => {
  change({ ...own, look: { color: "#BE185D" } });
  await open();
  type("Business name", "Mine");
  change({ name: "Zari Help", store_name: "Zari" });
  const before = row;
  press();
  expect(await alert()).toMatch(/^This was changed somewhere else/);
  expect(row).toBe(before);
});

test("the name arrives while a save is running: the form takes it only after that", async () => {
  await open();
  const names = await preview();
  pick("Pink");
  let answer = (_: object) => {};
  update.mockImplementationOnce(
    () =>
      new Promise((done) => {
        answer = done;
      }),
  );
  press();
  await act(() => vi.advanceTimersByTimeAsync(100));
  find();
  await pass();
  expect(screen.getByRole("button", { name: "Saving…" })).toBeDefined();
  expect(box("Business name").value).toBe(start.store_name);
  await act(async () => answer({ data: [] })); // the row changed in between
  expect(await alert()).toMatch(/^We couldn't save this/);
  expect(names()).toEqual([found.name, found.store_name]);
  press();
  await wentOn();
  expect(row).toMatchObject({ ...found, look: { color: "#BE185D" } });
});

test("Enter in the name box when the name has arrived, and the answer gets lost: it is still the owner's own work", async () => {
  await open();
  act(() => box("Business name").focus());
  type("Business name", "Asha");
  find();
  await pass();
  update.mockImplementationOnce((query) => {
    change((step(query, "update") as [Row])[0]);
    return { error: {} };
  });
  fireEvent.submit(box("Business name").form as HTMLFormElement);
  expect(await alert()).toMatch(/^We couldn't save this/);
  press();
  await wentOn();
  expect(row).toMatchObject({ name: "Asha Help", store_name: "Asha" });
});

test("the progress stands on top, and the form doesn't ask for it a second time", async () => {
  await open();
  expect(
    screen.getByRole("heading", { name: "Looking for the pages of your website" }),
  ).toBeDefined();
  for (let i = 0; i < 12; i++) await pass();
  expect(read).toHaveBeenCalledOnce();
  find();
  await pass();
  expect(read).toHaveBeenCalledTimes(2); // for the name
  expect(screen.getByText(/hasn't learned anything yet/)).toBeDefined();
  job.done = learned = 3;
  await pass();
  expect(
    screen.getByRole("heading", { name: "Reading your website: 3 of 40 pages" }),
  ).toBeDefined();
  expect(screen.getByText(/counts for the 77 answers/)).toBeDefined();
  job.done = learned = 9;
  for (let i = 0; i < 12; i++) await pass();
  expect(read).toHaveBeenCalledTimes(3); // for the words under the preview
});

const showBoth = async () => {
  show(
    <>
      <SetupLook />
      <YourBot />
    </>,
  );
  await screen.findByRole("button", { name: "Next: add to your website" });
};
const yourBot = () => screen.getByText("Bot name", { selector: "dt" }).nextSibling?.textContent;

test("Your bot has the name that learning found, when the owner changes nothing", async () => {
  await showBoth();
  find();
  await pass();
  expect(yourBot()).toBe("Kaveri Crafts Help");
});

test("the end of learning reaches Your bot too, also while the owner is in the name box", async () => {
  await showBoth();
  act(() => box("Business name").focus());
  find();
  await pass();
  expect(yourBot()).toBe(start.name);
  job = { ...job, status: "done" };
  learned = 40;
  await pass();
  expect(screen.getByRole("heading", { name: "Your bot has learned 40 pages" })).toBeDefined();
  expect(yourBot()).toBe("Kaveri Crafts Help");
});

test("when learning fails the owner reads it here and can try again, and what was typed stays", async () => {
  const post = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({}));
  await open();
  type("Business name", "Asha");
  job = { ...job, status: "failed", error: "website_closed" };
  await pass();
  expect(screen.getByRole("heading", { name: "We couldn't open your website" })).toBeDefined();
  expect(screen.getByRole("button", { name: "Change the address" })).toBeDefined();
  const filled = [...document.querySelectorAll(".bg-action")].map((part) => part.textContent);
  expect(filled).toEqual(["Next: add to your website"]);
  job = { ...job, status: "running", error: null };
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Looking for the pages of your website")).toBeDefined();
  expect(post.mock.calls[0]?.[0]).toBe("/api/bots/bot-1/learn");
  expect(box("Business name").value).toBe("Asha");
});

test.each([
  ["left alone", undefined, "silks.example"],
  ["changed", "Mine", "Mine"],
])(
  "another website address brings new names, and a name that the owner %s",
  async (_, typed, end) => {
    change({ name: "Asha", look: { color: "#BE185D" } });
    job = { ...job, status: "failed", error: "website_closed" };
    await open();
    await pass();
    if (typed) type("Business name", typed);
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      website_url = "https://silks.example"; // as change_website does
      change({ name: "silks.example Help", store_name: "silks.example" });
      return Response.json({});
    });
    fireEvent.click(screen.getByRole("button", { name: "Change the address" }));
    type("Website address", "silks.example");
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Start learning" }));
    await waitFor(() => expect(screen.queryByLabelText("Website address")).toBeNull());
    await pass();
    expect(box("Business name").value).toBe(end);
    press();
    await wentOn();
    expect(row).toMatchObject({ name: `${end} Help`, store_name: end });
  },
);

const contact = { whatsappNumber: "+919876543210", contactEmail: "hello@kaveri.example" };

test("visitors see the number and the email, so neither is filled in without a tap", async () => {
  const known = { ...settled.welcome_answers, whatsapp: "+919123456789" };
  const accounts = answers.accounts;
  answers.accounts = () => ({ data: { ...settled, welcome_answers: known } });
  await open();
  answers.accounts = accounts as typeof answers.accounts;
  expect(box("WhatsApp number").value).toBe("");
  expect(box("Business email").value).toBe("");
  expect(document.body.textContent).not.toMatch(/91234/);
  press();
  await wentOn();
  expect(row.rules).toEqual({});
  cleanup();
  router.push.mockClear();

  await open();
  fireEvent.click(screen.getByRole("button", { name: "Use priya@example.com" }));
  expect(box("Business email").value).toBe("priya@example.com");
  expect(document.activeElement).toBe(box("Business email"));
  expect(row.rules).toEqual({}); // only with Next
  press();
  await wentOn();
  expect(row.rules).toEqual({ contactEmail: "priya@example.com" });
});

test("the number and the email are saved in one change with the look, and other rules stay", async () => {
  change({ rules: { leadMode: "off", later: { a: 1 } } });
  await open();
  type("Business name", "Asha");
  type("WhatsApp number", "098765 43210");
  type("Business email", " hello@kaveri.example ");
  change({ rules: { leadMode: "start", later: { a: 1 } } }); // another tab
  press();
  await wentOn();
  expect(update).toHaveBeenCalledOnce();
  expect(row).toMatchObject({ store_name: "Asha", look: { color: "#0F766E" } });
  expect(row.rules).toEqual({ leadMode: "start", later: { a: 1 }, ...contact });

  // Coming back shows them. An empty box takes the number away, and leaves the email.
  cleanup();
  router.push.mockClear();
  await open();
  expect(box("WhatsApp number").value).toBe("9876543210");
  expect(box("Business email").value).toBe(contact.contactEmail);
  type("WhatsApp number", "");
  press();
  await wentOn();
  expect(row.rules).toMatchObject({ ...contact, whatsappNumber: null });
});

test("a number or an email that is wrong says why, and nothing is saved", async () => {
  await open();
  type("Business name", "Asha");
  type("Business email", "hello@");
  type("WhatsApp number", "98765");
  press();
  expect(screen.getByText("Enter an email like name@yourbusiness.in")).toBeDefined();
  expect(document.activeElement).toBe(
    screen.getByRole("textbox", {
      name: "WhatsApp number",
      description: "Enter all digits. Outside India, start with + and your country code.",
    }),
  );
  await pass();
  expect(update).not.toHaveBeenCalled();
  expect(router.push).not.toHaveBeenCalled();
});

test.each(["read", "update"])(
  "when saving fails at the %s, all of it stays as typed",
  async (at) => {
    await open();
    type("Business name", "Asha");
    type("WhatsApp number", "98765 43210");
    type("Business email", contact.contactEmail);
    if (at === "read") read.mockReturnValueOnce(undefined);
    else update.mockReturnValueOnce({ error: {} });
    press();
    expect(await alert()).toMatch(/^We couldn't save this/);
    const typed = ["Business name", "WhatsApp number", "Business email"].map(
      (one) => box(one).value,
    );
    expect(typed).toEqual(["Asha", "98765 43210", contact.contactEmail]);
    expect(row).toMatchObject({ ...start, rules: {} });
    press();
    await wentOn();
    expect(row).toMatchObject({ store_name: "Asha", rules: contact });
  },
);

test("somebody else's name takes the place of the owner's, but the typed number stays and is saved", async () => {
  await open();
  type("Business name", "Asha");
  type("WhatsApp number", "98765 43210");
  change({ name: "Theirs", store_name: "Their Shop" });
  press();
  expect(await alert()).toMatch(/^This was changed somewhere else/);
  expect(row.rules).toEqual({});
  fireEvent.click(screen.getByRole("button", { name: "Show what is saved now" }));
  expect(box("Business name").value).toBe("Their Shop");
  expect(box("WhatsApp number").value).toBe("98765 43210");
  expect(screen.getByText(/Not saved yet/)).toBeDefined();
  press();
  await wentOn();
  expect(row).toMatchObject({ name: "Theirs", store_name: "Their Shop" });
  expect(row.rules).toEqual({ whatsappNumber: contact.whatsappNumber });
});

test("a bot name that the owner chose in Look stays when they change the business's name", async () => {
  change({ name: "Zari" });
  await open();
  type("Business name", "Asha");
  press();
  await wentOn();
  expect(row).toMatchObject({ name: "Zari", store_name: "Asha" });
});

test("without internet it says so once, and both parts come back by themselves", async () => {
  read.mockReturnValue(undefined);
  const jobs = answers.jobs as (query: Query) => object;
  answers.jobs = () => ({ error: {} });
  show();
  expect(await alert()).toMatch(/^We couldn't load this/);
  await pass();
  expect(screen.getAllByRole("alert")).toHaveLength(1);
  read.mockImplementation(() => row);
  answers.jobs = jobs;
  await pass();
  expect(nextButton()).toBeDefined();
  expect(screen.getByText("Looking for the pages of your website")).toBeDefined();
});

test("in Safari the page moves along when the progress above it changes its height", async () => {
  const scroll = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
  await open();
  const tell = (top: number, height: number) => {
    const target = document.createElement("div");
    target.getBoundingClientRect = () => ({ top, height }) as DOMRect;
    FakeObserver.tell([{ target }]);
  };
  tell(80, 200); // the owner sees it
  tell(80, 230);
  expect(scroll).not.toHaveBeenCalled();
  tell(-900, 300); // it is far above
  expect(scroll).toHaveBeenLastCalledWith(0, 70);
  tell(-900, 240);
  expect(scroll).toHaveBeenLastCalledWith(0, -60);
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
  type("Business name", "");
  press();
  vi.useRealTimers();
  const rules = { "color-contrast": { enabled: false } }; // jsdom draws nothing
  const { violations } = await axe.run(document.body, { rules, iframes: false });
  expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);
});
