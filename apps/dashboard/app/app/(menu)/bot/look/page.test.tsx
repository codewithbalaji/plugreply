import { createRequire } from "node:module";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { OwnerGate } from "../../../../../components/Owner";
import { answers, getSession, type Query, step } from "../../../../../test/fake-db";
import { getUser } from "../../../../../test/fake-server";
import { POST } from "../../../../api/uploads/logo/route";
import YourBot from "../page";
import Look from "./page";

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/app/bot/look",
}));
const router = { replace: vi.fn() };
vi.mock("../../../../../lib/supabase", () => import("../../../../../test/fake-db"));
// For the one test that asks the real server route.
vi.mock("next/headers", async () => (await import("../../../../../test/fake-server")).nextHeaders);
vi.mock("@supabase/ssr", async () => (await import("../../../../../test/fake-server")).ssr);
vi.mock(
  "@opennextjs/cloudflare",
  async () => (await import("../../../../../test/fake-server")).cloudflare,
);
vi.mock("../../../../../lib/logo", () => ({ smallLogo: async () => ({ png: "AAAA" }) }));

const key = `pk_${"0a".repeat(18)}`;
type Row = { name: string; store_name: string; look: unknown };
const website_url = "https://a.in";
/** The bot's row. Like the real one, it gets a new updated_at with every change. */
let row: Row & { updated_at: string };
const change = (values: Partial<Row>) => {
  row = { ...row, ...values, updated_at: `${row.updated_at}+` };
};
let learned = 1;
type Answer = { data?: unknown; error?: unknown };
const read = vi.fn<(query: Query) => Answer | Promise<Answer>>();
const update = vi.fn<(query: Query) => Answer | Promise<Answer>>();
const sentIn = (query: Query) => (step(query, "update") as [Row])[0];
const eq = (query: Query, column: string) =>
  query.steps.find(([name, by]) => name === "eq" && by === column)?.[2];

beforeEach(() => {
  vi.resetAllMocks();
  learned = 1;
  const user = { email: "priya@example.com" };
  getSession.mockResolvedValue({ data: { session: { user, access_token: "mine" } } });
  row = { name: "A Help", store_name: "Asha Sarees", look: {}, updated_at: "1" };
  read.mockImplementation(() => ({ data: row }));
  update.mockImplementation((query) => {
    if (eq(query, "id") !== "bot-1" || eq(query, "updated_at") !== row.updated_at) {
      return { data: [] };
    }
    change(sentIn(query));
    return { data: [{ ...row, website_url }] };
  });
  answers.sources = () => ({ count: learned });
  answers.bots = async (query) => {
    if (step(query, "update")) return update(query);
    if (step(query, "single")) {
      const { data, ...rest } = await read(query);
      const accounts = { plans: { show_powered_by: true, max_ai_a_day: 77 } };
      return { ...rest, data: data && { ...data, website_url, accounts } };
    }
    const rest = { website_url, public_key: key, confirmed_url: website_url };
    return { data: [{ id: "bot-1", name: row.name, store_name: row.store_name, ...rest }] };
  };
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
const open = async () => {
  render(
    <OwnerGate>
      <Look />
      <YourBot />
    </OwnerGate>,
  );
  await screen.findByRole("button", { name: "Save" });
};
const box = (name: string) => screen.getByRole<HTMLInputElement>("textbox", { name });
const type = (name: string, value: string) => fireEvent.change(box(name), { target: { value } });
const radio = (name: string) => screen.getByRole<HTMLInputElement>("radio", { name });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const saved = () => screen.findByText("Saved. Your website shows it within a minute.");
const failed = async () =>
  expect((await screen.findByRole("alert")).textContent).toBe(
    "We couldn't save this. Check your internet and try again.",
  );
const refused = async () =>
  expect((await screen.findByRole("alert")).textContent).toMatch(
    /^This was changed somewhere else, so yours isn't saved\./,
  );
const unsaved = () => screen.queryByText("Not saved yet. Press Save.") !== null;
const chatButton = () => screen.getByRole("img", { name: /^The button on your website/ });

const frame = () => screen.queryByTitle<HTMLIFrameElement>("Preview of your chat");
/** The chat window in the frame, once it is there, and the looks we sent it. */
async function chatWindow() {
  const page = frame()?.contentWindow as Window;
  const told = vi.spyOn(page, "postMessage").mockImplementation(() => {});
  const say = (type: string, from: { origin?: string; source?: Window } = {}) =>
    act(async () => {
      const init = { data: { type, v: 1 }, origin: "https://chat.test", source: page, ...from };
      window.dispatchEvent(new MessageEvent("message", init));
    });
  return { told, say, config: () => told.mock.lastCall?.[0].config };
}

const ready = {
  logoUrl: null as string | null,
  color: "#0F766E",
  welcome: "Hi! How can I help you?",
  suggestions: ["What do you offer?", "What are your prices?", "How can I contact you?"],
  position: "right",
  buttonText: null,
  theme: "auto",
  design: "classic",
};
/** Its name is followed by its line. */
const design = (name: string) =>
  screen.getByRole<HTMLInputElement>("radio", { name: new RegExp(`^${name}`) });

test("a new bot shows the ready-made look, and nothing that doesn't work yet", async () => {
  await open();
  expect(screen.getByRole("heading", { name: "Look" })).toBeDefined();
  const colors = within(screen.getByRole("group", { name: "Colour" })).getAllByRole("radio");
  expect(colors.map((one) => one.closest("label")?.textContent)).toEqual([
    ...["Teal", "Green", "Blue", "Purple", "Pink", "Red", "Yellow", "Black"],
    "My own colour",
  ]);
  for (const name of ["Teal", "Bottom right", "Same as the visitor's phone"]) {
    expect(radio(name).checked, name).toBe(true);
  }
  expect(box("Business name").value).toBe("Asha Sarees");
  expect(box("Bot name").value).toBe("A Help");
  expect(box("Welcome words").value).toBe(ready.welcome);
  expect([1, 2, 3].map((n) => box(`Question ${n}`).value)).toEqual(ready.suggestions);
  expect(box("Text on the button").value).toBe("");
  expect(unsaved()).toBe(false);
  expect(screen.queryByRole("textbox", { name: "Colour code" })).toBeNull();
  expect(document.body.textContent).not.toMatch(/hex/i);
});

test("four designs with a picture each, in the owner's colour, light or dark", async () => {
  await open();
  const four = within(screen.getByRole("group", { name: "Design" })).getAllByRole("radio");
  const names = four.map((one) => one.closest("label")?.textContent);
  expect(names.map((name) => name?.match(/^(Classic|Clean|Friendly|Bold)[A-Z].+\.$/)?.[1])).toEqual(
    ["Classic", "Clean", "Friendly", "Bold"],
  );
  expect(four.map((one) => (one as HTMLInputElement).checked)).toEqual([true, false, false, false]);
  const pictures = () =>
    four.map((one) => one.closest("label")?.querySelector("[aria-hidden=true]") as HTMLElement);
  const colors = () => pictures().map(({ style }) => style.getPropertyValue("--bot"));
  expect(colors()).toEqual(Array(4).fill("#0F766E"));
  expect(pictures()[0]?.dataset.theme).toBeUndefined();
  fireEvent.click(radio("Yellow"));
  fireEvent.click(radio("Dark"));
  expect(colors()).toEqual(Array(4).fill("#FACC15"));
  expect(pictures().map(({ dataset }) => dataset.theme)).toEqual(Array(4).fill("dark"));
  // A code that isn't finished doesn't change them.
  fireEvent.click(radio("My own colour"));
  type("Colour code", "#1D4");
  expect(colors()).toEqual(Array(4).fill("#FACC15"));
});

test("while loading it says so, and when that fails the owner can try again", async () => {
  read.mockReturnValue({ error: {} });
  render(
    <OwnerGate>
      <Look />
    </OwnerGate>,
  );
  expect((await screen.findByRole("alert")).textContent).toMatch(/^We couldn't load this/);
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  read.mockImplementation(() => ({ data: row }));
  press("Try again");
  expect(await screen.findByRole("button", { name: "Save" })).toBeDefined();
});

test("what the owner chooses is saved, and shows when the screen opens again, and elsewhere", async () => {
  await open();
  fireEvent.click(design("Bold"));
  fireEvent.click(radio("Pink"));
  type("Business name", " Asha Silks ");
  type("Bot name", "Asha");
  type("Welcome words", "Vanakkam! 🙏");
  type("Question 1", " Do you ship to Pune? ");
  type("Question 2", "  ");
  type("Question 3", "");
  fireEvent.click(radio("Bottom left"));
  type("Text on the button", "Ask us");
  fireEvent.click(radio("Dark"));
  expect(unsaved()).toBe(true);
  expect(update).not.toHaveBeenCalled();
  press("Save");
  const button = screen.getByRole("button", { name: "Saving…" });
  expect(button.closest("fieldset")?.disabled).toBe(true);
  const message = await saved();
  expect(message.getAttribute("role")).toBe("status");
  await waitFor(() => expect(document.activeElement).toBe(button));
  expect(unsaved()).toBe(false);
  expect(row).toMatchObject({ name: "Asha", store_name: "Asha Silks" });
  expect(row.look).toEqual({
    logoUrl: null,
    color: "#BE185D",
    welcome: "Vanakkam! 🙏",
    suggestions: ["Do you ship to Pune?"],
    position: "left",
    buttonText: "Ask us",
    theme: "dark",
    design: "bold",
  });
  // Only these columns: the rest of the bot can't change here.
  expect(Object.keys(sentIn(update.mock.calls[0]?.[0] as Query))).toEqual([
    "name",
    "store_name",
    "look",
  ]);
  // "Your bot" keeps its own copy of the name.
  await waitFor(() =>
    expect(screen.getByText("Bot name", { selector: "dt" }).nextSibling?.textContent).toBe("Asha"),
  );

  cleanup();
  await open();
  for (const name of ["Pink", "Bottom left", "Dark"]) expect(radio(name).checked, name).toBe(true);
  expect(design("Bold").checked).toBe(true);
  expect(box("Business name").value).toBe("Asha Silks");
  expect([1, 2, 3].map((n) => box(`Question ${n}`).value)).toEqual([
    "Do you ship to Pune?",
    "",
    "",
  ]);
  expect(box("Text on the button").value).toBe("Ask us");
});

test("a saved look with odd values opens, and saving keeps what this screen doesn't know", async () => {
  const later = { shape: "star", extra: { b: 1, a: [2] } };
  change({
    look: {
      ...later,
      color: "red;}",
      logoUrl: "https://files.test/a.png",
      welcome: 7,
      suggestions: ["x".repeat(61)],
      position: "top",
      buttonText: "x".repeat(21),
      theme: "black",
      design: "BOLD",
    },
  });
  await open();
  expect(radio("Teal").checked).toBe(true);
  expect(design("Classic").checked).toBe(true);
  expect(box("Question 1").value).toBe("What do you offer?");
  fireEvent.click(radio("Blue"));
  press("Save");
  await saved();
  expect(row.look).toEqual({ ...later, ...ready, color: "#1D4ED8" });
});

test.each([[null], ["text"], [7], [[]], [["a"]]])(
  "a look that is %j opens and can be saved",
  async (look) => {
    change({ look });
    await open();
    press("Save");
    await saved();
    expect(row.look).toMatchObject(ready);
  },
);

test.each([
  ["Business name", "", "Type something."],
  ["Business name", "x".repeat(61), "Use 60 letters or fewer."],
  ["Bot name", "  ", "Type something."],
  ["Bot name", "A", "Use 2 letters or more."],
  ["Bot name", "x".repeat(41), "Use 40 letters or fewer."],
  ["Welcome words", " ", "Type something."],
  ["Welcome words", "x".repeat(201), "Use 200 letters or fewer."],
  ["Question 3", "x".repeat(61), "Use 60 letters or fewer."],
  ["Text on the button", "x".repeat(21), "Use 20 letters or fewer."],
])("%s: %j isn't saved, and says why", async (name, typed, words) => {
  await open();
  type("Question 2", ""); // an empty box before the wrong one doesn't move the message
  type(name, typed);
  press("Save");
  const field = screen.getByRole("textbox", { name, description: words });
  expect(field.getAttribute("aria-invalid")).toBe("true");
  expect(document.activeElement).toBe(field);
  expect(box(name).value).toBe(typed);
  expect(read).toHaveBeenCalledOnce(); // only when the screen opened
  type(name, "Fine");
  expect(screen.queryByText(words)).toBeNull();
});

test("with more than one wrong box, the cursor goes to the first on the screen", async () => {
  await open();
  type("Text on the button", "x".repeat(21));
  type("Bot name", "");
  type("Business name", "");
  press("Save");
  expect(screen.getAllByRole("alert")).toHaveLength(3);
  expect(document.activeElement).toBe(box("Business name"));
});

test.each([
  ["Bot name", 40],
  ["Text on the button", 20],
  ["Question 1", 60],
])("%s: %i emoji or Tamil signs fit, whole", async (name, most) => {
  await open();
  for (const typed of ["😀".repeat(most), "கோ".repeat(most / 2)]) {
    type(name, typed);
    expect(screen.getByText("0 letters left")).toBeDefined();
    press("Save");
    await saved();
    expect(JSON.stringify(row)).toContain(typed);
    expect(box(name).value).toBe(typed);
  }
  type(name, "😀".repeat(most + 1));
  expect(screen.getByText("1 letter too many")).toBeDefined();
});

const code = () => box("Colour code");
const picker = () => screen.getByLabelText<HTMLInputElement>("Pick it");
test.each([
  ["#e4572e", "#E4572E"],
  [" E4572E ", "#E4572E"],
])("my own colour: %j is saved as %s", async (typed, color) => {
  await open();
  fireEvent.click(radio("My own colour"));
  expect(code().value).toBe("#0F766E"); // it starts with the colour of now
  type("Colour code", typed);
  expect(picker().value).toBe(color.toLowerCase());
  press("Save");
  await saved();
  expect(row.look).toMatchObject({ color });
  expect(radio("My own colour").checked).toBe(true);
  expect(code().value).toBe(color);
});

test("my own colour can be picked, and a wrong code says what to do", async () => {
  await open();
  fireEvent.click(radio("My own colour"));
  fireEvent.change(picker(), { target: { value: "#ffe600" } });
  expect(code().value).toBe("#FFE600");
  expect(chatButton().firstElementChild?.getAttribute("style")).toBe(
    "background-color: rgb(255, 230, 0); color: rgb(0, 0, 0);",
  );
  for (const typed of ["", "red", "#FA0", "#12345", "#0F766E;", "#gggggg", "Rs 500"]) {
    type("Colour code", typed);
    expect(picker().value).toBe("#ffe600");
    press("Save");
    const words = "Enter a code like #0F766E, or pick a colour next to it.";
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Colour code", description: words }),
    );
  }
  expect(update).not.toHaveBeenCalled();
  fireEvent.click(radio("Red"));
  expect(screen.queryByRole("alert")).toBeNull();
  press("Save");
  await saved();
  expect(row.look).toMatchObject({ color: "#B91C1C" });
});

test("while a code is typed the preview keeps the last good colour: three letters aren't a colour yet", async () => {
  await open();
  const { say, config } = await chatWindow();
  await say("pr:hello");
  fireEvent.click(radio("My own colour"));
  for (const typed of ["", "#", "#1", "#1D", "#1D4", "#1D4E", "#1D4ED"]) {
    type("Colour code", typed);
    expect(config().look.color, typed).toBe("#0F766E");
  }
  type("Colour code", "#1D4ED8");
  expect(config().look.color).toBe("#1D4ED8");
});

test("a ready colour that was saved in small letters is still that one", async () => {
  change({ look: { color: "#be185d" } });
  await open();
  expect(radio("Pink").checked).toBe(true);
});

test("another tab saved after this one opened: nothing is overwritten, and the owner can go on", async () => {
  await open();
  type("Bot name", "Mine");
  const theirs = { color: "#1D4ED8" };
  change({ store_name: "Theirs", look: theirs });
  for (let i = 0; i < 2; i++) {
    press("Save"); // also when it is pressed again
    await refused();
    expect(box("Bot name").value).toBe("Mine");
  }
  expect(update).not.toHaveBeenCalled();
  press("Show what is saved now");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Save" }));
  expect([box("Bot name").value, box("Business name").value]).toEqual(["A Help", "Theirs"]);
  expect(radio("Blue").checked).toBe(true);
  expect(unsaved()).toBe(false);
  type("Bot name", "Mine");
  press("Save");
  await saved();
  expect(row).toMatchObject({ name: "Mine", store_name: "Theirs", look: theirs });
});

const newNames = { name: "Kaveri Help", store_name: "Kaveri Crafts" };
test("learning named the bot after the form was opened: the names are taken over, and the rest is saved", async () => {
  await open();
  const { say, config } = await chatWindow();
  await say("pr:hello");
  fireEvent.click(radio("Pink"));
  type("Bot name", "Mine");
  type("Bot name", "A Help"); // typed back: nothing of the owner's is lost
  change(newNames);
  press("Save");
  await saved();
  expect(row).toMatchObject({ ...newNames, look: { color: "#BE185D" } });
  expect([box("Bot name").value, box("Business name").value]).toEqual([
    "Kaveri Help",
    "Kaveri Crafts",
  ]);
  // The preview hears it a moment after the form shows it.
  await waitFor(() =>
    expect(config()).toMatchObject({ name: "Kaveri Help", storeName: "Kaveri Crafts" }),
  );
  type("Bot name", "Mine"); // and on from there
  press("Save");
  await saved();
  expect(row).toMatchObject({ name: "Mine", store_name: "Kaveri Crafts" });
});

test.each([
  ["Business name", { name: "Kaveri Help" }, { name: "Kaveri Help", store_name: "Mine" }],
  ["Bot name", { store_name: "Kaveri Crafts" }, { name: "Mine", store_name: "Kaveri Crafts" }],
])(
  "the owner typed only the %s, and only the other one is new: both stay",
  async (touched, theirs, both) => {
    await open();
    type(touched, "Mine");
    change(theirs);
    press("Save");
    await saved();
    expect(row).toMatchObject(both);
  },
);

test.each([
  ["Business name", { store_name: "Kaveri Crafts" }],
  ["Bot name", { name: "Kaveri Help" }],
  ["Bot name", newNames], // the other one was left alone, but this one is new on both sides
])(
  "the owner typed the %s, and it is new elsewhere too: nothing is overwritten",
  async (touched, theirs) => {
    await open();
    type(touched, "Mine");
    change(theirs);
    const before = row;
    press("Save");
    await refused();
    expect(update).not.toHaveBeenCalled();
    expect(row).toBe(before);
    expect(box(touched).value).toBe("Mine");
  },
);

// Only setup knows our own names from somebody's. Here another phone may have typed them.
const start = { name: "a.in Help", store_name: "a.in" };
test("names made like ours, from another phone, are refused too when the owner typed one", async () => {
  change({ ...start, look: ready });
  await open();
  type("Bot name", "Old tab");
  change({ name: "Asha Sarees Help", store_name: "Asha Sarees" });
  const before = row;
  press("Save");
  await refused();
  expect(row).toBe(before);
});

test("new names don't show by themselves here, and what the owner saved stays on the screen", async () => {
  learned = 0;
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const ours = { name: "Kaveri Crafts Help", store_name: "Kaveri Crafts" };
    change({ ...ours, look: ready });
    await open();
    type("Bot name", start.name); // the names of the address again
    type("Business name", start.store_name);
    press("Save");
    await saved();
    change(ours);
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect([box("Bot name").value, box("Business name").value]).toEqual(Object.values(start));
  } finally {
    vi.useRealTimers();
  }
});

test("new names together with another look are somebody's work: nothing is overwritten", async () => {
  await open();
  fireEvent.click(radio("Pink"));
  change({ ...newNames, look: { color: "#1D4ED8" } });
  press("Save");
  await refused();
  expect(update).not.toHaveBeenCalled();
});

test("a save that failed doesn't make the owner's name look untouched", async () => {
  change({ look: ready }); // so what is sent differs in the name only
  await open();
  type("Bot name", "Mine");
  update.mockReturnValueOnce({ error: {} });
  press("Save");
  await failed();
  change({ name: "Kaveri Help" });
  press("Save");
  await refused();
  expect(row.name).toBe("Kaveri Help");
  expect(box("Bot name").value).toBe("Mine");
});

test("this tab can save again and again, also when the bot was seen on a website meanwhile", async () => {
  await open();
  for (const name of ["One", "Two", "Three"]) {
    change({}); // only updated_at, as after a visit or a page that was learned
    type("Bot name", name);
    press("Save");
    await saved();
    expect(row.name).toBe(name);
  }
});

test("a change between reading and saving isn't overwritten", async () => {
  await open();
  type("Bot name", "Mine");
  read.mockImplementationOnce(() => {
    const before = row;
    change({ name: "Theirs" });
    return { data: before };
  });
  press("Save");
  await failed();
  expect(row.name).toBe("Theirs");
  press("Save");
  await refused();
  expect(row.name).toBe("Theirs");
});

test("when the reply got lost after saving, it isn't somebody else's change", async () => {
  await open();
  type("Bot name", "Mine");
  update.mockImplementationOnce((query) => {
    // The database gives the fields back in another order.
    const { look, ...names } = sentIn(query);
    change({ ...names, look: Object.fromEntries(Object.entries(look as object).reverse()) });
    return { error: {} };
  });
  press("Save");
  await failed();
  type("Bot name", "Mine again");
  press("Save");
  await saved();
  expect(row.name).toBe("Mine again");
});

test.each(["read", "update"])("when saving fails at the %s, what was typed stays", async (at) => {
  await open();
  type("Bot name", "Mine");
  (at === "read" ? read : update).mockReturnValueOnce({ error: {} });
  press("Save");
  await failed();
  const button = screen.getByRole("button", { name: "Save" });
  await waitFor(() => expect(document.activeElement).toBe(button));
  expect(box("Bot name").value).toBe("Mine");
  expect(row.name).toBe("A Help");
  press("Save");
  await saved();
  expect(row.name).toBe("Mine");
  type("Bot name", "Other");
  expect(screen.queryByText(/^Saved\./)).toBeNull(); // no longer true
});

test("each change goes to the preview at once, in the same frame, and nothing is saved", async () => {
  await open();
  const before = frame();
  expect(before?.getAttribute("src")).toBe(`https://chat.test/w/${key}?preview=1`);
  const { told, say, config } = await chatWindow();
  fireEvent.click(radio("Red")); // nobody listens yet
  expect(told).not.toHaveBeenCalled();
  await say("pr:hello");
  await say("pr:ready");
  expect(told).toHaveBeenCalledExactlyOnceWith(
    {
      type: "pr:init",
      v: 1,
      pageUrl: `${location.origin}/`,
      open: false, // the cursor stays in the form
      fresh: true, // the welcome shows, not yesterday's try-out
      accessToken: "mine",
      config: {
        name: "A Help",
        storeName: "Asha Sarees",
        welcome: ready.welcome,
        suggestedQuestions: ready.suggestions,
        showPoweredBy: true,
        look: {
          color: "#B91C1C",
          logoUrl: null,
          position: "right",
          buttonText: null,
          theme: "auto",
          design: "classic",
        },
      },
    },
    "https://chat.test",
  );
  box("Bot name").focus();
  type("Bot name", "Asha");
  expect(told).toHaveBeenCalledTimes(2);
  expect(config().name).toBe("Asha");
  type("Business name", "Zari");
  type("Welcome words", "Namaste");
  type("Question 2", "");
  fireEvent.click(radio("Light"));
  fireEvent.click(design("Friendly"));
  expect(config()).toMatchObject({
    storeName: "Zari",
    welcome: "Namaste",
    suggestedQuestions: ["What do you offer?", "How can I contact you?"],
    look: { theme: "light", design: "friendly" },
  });
  expect(document.activeElement).toBe(box("Bot name"));
  expect(frame()).toBe(before);
  expect(update).not.toHaveBeenCalled();
});

const logo = "/logo/0b0a3d0e-7a51-4b0e-9d4e-111111111111/0b0a3d0e-7a51-4b0e-9d4e-222222222222.png";
const picture = () =>
  screen.getByRole("group", { name: "Logo" }).querySelector("img")?.getAttribute("src");
/** Picks a picture. It arrives when the test says so. */
async function pickLogo() {
  let arrive = (_response: Response) => {};
  const fetched = vi.fn(() => new Promise<Response>((done) => (arrive = done)));
  vi.stubGlobal("fetch", fetched);
  await act(async () => {
    const files = [new File(["x"], "logo.png")];
    fireEvent.change(screen.getByLabelText("Choose a picture for your logo"), {
      target: { files },
    });
  });
  expect(fetched).toHaveBeenCalledOnce();
  return (response: Response) =>
    act(async () => {
      arrive(response);
    });
}

test("a new logo shows in the preview before Save, and what was typed meanwhile stays", async () => {
  await open();
  const { say, config } = await chatWindow();
  await say("pr:hello");
  await say("pr:ready");
  const arrives = await pickLogo();
  type("Bot name", "Asha");
  const button = screen.getByRole<HTMLButtonElement>("button", { name: "Waiting for your logo…" });
  expect(button.disabled).toBe(true); // or it would save without the logo
  await arrives(Response.json({ logoUrl: logo }));
  expect(box("Bot name").value).toBe("Asha");
  expect(picture()).toBe(`https://chat.test${logo}`);
  expect(config()).toMatchObject({ name: "Asha", look: { logoUrl: logo } });
  expect(unsaved()).toBe(true);
  expect(update).not.toHaveBeenCalled();

  press("Save");
  await saved();
  expect(row).toMatchObject({ name: "Asha", look: { ...ready, logoUrl: logo } });

  press("Remove the logo");
  expect(picture()).toBeUndefined();
  expect(config().look.logoUrl).toBeNull();
  expect(row.look).toMatchObject({ logoUrl: logo }); // until Save
  press("Save");
  await waitFor(() => expect(row.look).toMatchObject({ logoUrl: null }));
});

test("a logo that didn't arrive changes nothing, and Save works again", async () => {
  change({ look: { logoUrl: logo } });
  await open();
  const arrives = await pickLogo();
  await arrives(Response.json({ error: { code: "INTERNAL", message: "No." } }, { status: 500 }));
  expect(screen.getByRole("alert").textContent).toBe("No.");
  expect(picture()).toContain(logo);
  expect(unsaved()).toBe(false);
  fireEvent.click(radio("Blue"));
  press("Save");
  await saved();
  expect(row.look).toMatchObject({ logoUrl: logo, color: "#1D4ED8" });
});

test("a logo from another phone isn't overwritten, and shows when the owner asks for it", async () => {
  await open();
  const theirs = logo.replace("2.png", "3.png");
  change({ look: { logoUrl: theirs } });
  await (await pickLogo())(Response.json({ logoUrl: logo }));
  press("Save");
  await refused();
  expect(row.look).toEqual({ logoUrl: theirs });
  press("Show what is saved now");
  expect(picture()).toContain(theirs);
});

test("when the answer to a newer logo gets lost, the one in the form can still be saved, and its file is there", async () => {
  const botId = "0b0a3d0e-7a51-4b0e-9d4e-111111111111";
  /** A real picture of one dot. */
  const png =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  vi.stubGlobal("Blob", (await import("node:buffer")).Blob); // jsdom's own can't be read by Response
  vi.stubEnv("APP_URL", "https://app.test");
  vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_only_for_tests");
  getUser.mockResolvedValue({ data: { user: { id: "owner-a" } } });
  const files: string[] = [];
  const { bots } = answers;
  let isLost = false;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url === "/api/uploads/logo") {
      const mine = { id: botId, account_id: "account-a", status: "ready" };
      answers.bots = () => ({ data: { ...mine, look: row.look } });
      const headers = { Origin: "https://app.test" };
      const body = JSON.stringify({ botId, png });
      const response = await POST(
        new Request(`https://app.test${url}`, { method: "POST", headers, body }),
      );
      answers.bots = bots as (typeof answers)[string];
      if (isLost) throw new TypeError("no internet");
      return response;
    }
    const file = String(url).split("/storage/v1/object/")[1] ?? "";
    if (file === "list/logos") {
      return Response.json([...files].reverse().map((key) => ({ name: key.split("/")[1] })));
    }
    if (init.method === "DELETE") {
      for (const key of JSON.parse(String(init.body)).prefixes) files.splice(files.indexOf(key), 1);
      return Response.json([]);
    }
    files.push(file.replace("logos/", ""));
    return Response.json({ Id: "1", Key: file });
  });
  const pick = () =>
    fireEvent.change(screen.getByLabelText("Choose a picture for your logo"), {
      target: { files: [new File(["x"], "logo.png")] },
    });

  await open();
  pick();
  await waitFor(() => expect(picture()).toBeDefined());
  const shown = picture();
  isLost = true;
  pick();
  await screen.findByRole("alert");
  expect(files).toHaveLength(2);
  expect(picture()).toBe(shown);
  press("Save");
  await saved();
  const { logoUrl } = row.look as { logoUrl: string };
  expect(shown).toBe(`https://chat.test${logoUrl}`);
  expect(files).toContain(logoUrl.replace("/logo/", ""));
});

test("when the reply got lost after saving a logo, it isn't somebody else's change", async () => {
  await open();
  await (await pickLogo())(Response.json({ logoUrl: logo }));
  update.mockImplementationOnce((query) => {
    change(sentIn(query));
    return { error: { message: "gone" } };
  });
  press("Save");
  await failed();
  press("Save");
  await saved();
  expect(row.look).toMatchObject({ logoUrl: logo });
});

test("what can't be saved doesn't get to the preview: it keeps the last good one", async () => {
  await open();
  const { say, config } = await chatWindow();
  await say("pr:hello");
  type("Bot name", "Asha");
  type("Bot name", "x".repeat(41));
  type("Question 1", "x".repeat(61));
  type("Text on the button", "😀".repeat(20));
  type("Text on the button", "😀".repeat(21));
  expect(config().name).toBe("Asha");
  expect(config().suggestedQuestions).toEqual(ready.suggestions);
  expect(config().look.buttonText).toBe("😀".repeat(20));
  type("Bot name", "Ash"); // and goes on
  expect(config().name).toBe("Ash");
  type("Bot name", ""); // the window has its own word for this
  expect(config().name).toBe("");
});

test("another page never gets the owner's sign-in or the look", async () => {
  await open();
  const { told, say } = await chatWindow();
  await say("pr:hello", { origin: "https://evil.example" });
  await say("pr:hello", { origin: "https://chat.test.evil.example" });
  await say("pr:hello", { source: window });
  type("Bot name", "Asha");
  expect(told).not.toHaveBeenCalled();
  await say("pr:hello");
  type("Bot name", "Asha Help");
  expect(told.mock.calls.map(([, address]) => address as unknown)).toEqual([
    "https://chat.test",
    "https://chat.test",
  ]);
});

test("the button is drawn with its colour, text, corner and edges", async () => {
  await open();
  const drawn = () => chatButton().firstElementChild as HTMLElement;
  expect(chatButton().getAttribute("aria-label")).toBe(
    "The button on your website: Teal, only the icon, bottom right",
  );
  expect(drawn().dataset.theme).toBeUndefined();
  fireEvent.click(radio("Yellow"));
  fireEvent.click(radio("Bottom left"));
  fireEvent.click(radio("Dark"));
  type("Text on the button", "<b>Ask</b>");
  expect(chatButton().getAttribute("aria-label")).toBe(
    "The button on your website: Yellow, “<b>Ask</b>”, bottom left",
  );
  expect(chatButton().className).toContain("justify-start");
  expect(drawn().textContent).toBe("<b>Ask</b>");
  expect(drawn().dataset.theme).toBe("dark");
  expect(drawn().className).not.toContain("nowrap"); // long text wraps, as on the website
  expect(drawn().style.color).toBe("rgb(0, 0, 0)"); // black on yellow
  const round = drawn().className;
  fireEvent.click(design("Bold"));
  expect(drawn().style.backgroundColor).toBe("rgb(250, 204, 21)");
  expect(drawn().className).not.toBe(round);
  // In Clean the owner's colour is only the edge, and the words have the normal colour.
  fireEvent.click(design("Clean"));
  expect(drawn().getAttribute("style")).toBe("border-color: rgb(250, 204, 21);");
});

test("the preview can't load: the form still works, and the preview can come back", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    await open();
    await act(() => vi.advanceTimersByTimeAsync(15_000));
    expect(screen.getByRole("alert").textContent).toMatch(/^The preview isn't there right now/);
    expect(frame()).toBeNull();
    type("Bot name", "Mine");
    press("Save");
    await saved();
    expect(row.name).toBe("Mine");
    press("Try again");
    const { say, config } = await chatWindow();
    await say("pr:hello");
    expect(config().name).toBe("Mine");
    await say("pr:ready");
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(screen.queryByRole("alert")).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

test("the owner knows that questions in the preview count for the day", async () => {
  await open();
  expect(screen.getByText(/counts for the 77 answers your plan gives in 24 hours/)).toBeDefined();
});

test("a bot that knows nothing has a preview too, and what is typed stays when it has learned", async () => {
  learned = 0;
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    await open();
    expect(frame()).not.toBeNull();
    expect(screen.getByText(/hasn't learned anything yet, so it can't answer/)).toBeDefined();
    type("Bot name", "Mine");
    fireEvent.click(radio("Pink"));
    const before = frame();
    learned = 1;
    change({ store_name: "asha.in" });
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(screen.getByText(/counts for the 77 answers/)).toBeDefined();
    expect(box("Bot name").value).toBe("Mine");
    expect(frame()).toBe(before);
    // Learning gave the business its real name. The owner didn't touch that one, so nobody's work is lost.
    press("Save");
    await saved();
    expect(row).toMatchObject({ name: "Mine", store_name: "asha.in", look: { color: "#BE185D" } });
    expect(box("Business name").value).toBe("asha.in");
  } finally {
    vi.useRealTimers();
  }
});

test("nothing for axe to complain about: the form, my own colour, and wrong boxes", async () => {
  // axe-core comes with the browser tests' @axe-core/playwright.
  const near = createRequire(createRequire(import.meta.url).resolve("@axe-core/playwright"));
  type Found = { violations: { id: string; nodes: { html: string }[] }[] };
  const axe: { run(page: Element, options: object): Promise<Found> } = near("axe-core");
  const check = async () => {
    // jsdom draws nothing, so colours can't be checked here. The layout, which isn't here, brings the <main>.
    const rules = { "color-contrast": { enabled: false }, region: { enabled: false } };
    const { violations } = await axe.run(document.body, { rules, iframes: false });
    expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);
  };
  await open();
  await check();
  fireEvent.click(radio("My own colour"));
  type("Colour code", "red");
  type("Bot name", "");
  press("Save");
  await check();
});

test("saved text stays text", async () => {
  const attack = "<img src=x onerror=alert(1)>";
  change({ name: attack, look: { welcome: attack, suggestions: [attack] } });
  await open();
  expect(box("Welcome words").value).toBe(attack);
  expect(document.querySelector("img")).toBeNull();
});

test("Your bot leads here", async () => {
  await open();
  expect(screen.getByRole("link", { name: /^Look/ }).getAttribute("href")).toBe("/app/bot/look");
});
