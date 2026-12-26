import { defaultRules } from "@bellreply/shared/schemas/bot-settings";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { OwnerGate } from "../../../../../components/Owner";
import { answers, getSession, type Query, step } from "../../../../../test/fake-db";
import YourBot from "../page";
import Rules from "./page";

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/app/bot/rules",
}));
const router = { replace: vi.fn() };
vi.mock("../../../../../lib/supabase", () => import("../../../../../test/fake-db"));

/** The bot's row. Like the real one, it gets a new updated_at with every change. */
let row: { rules: unknown; updated_at: string };
const change = (rules: unknown) => {
  row = { rules, updated_at: `${row?.updated_at ?? ""}+` };
};
type Answer = { data?: unknown; error?: unknown };
const read = vi.fn<(query: Query) => Answer | Promise<Answer>>();
const update = vi.fn<(query: Query) => Answer | Promise<Answer>>();
const rulesIn = (query: Query) => (step(query, "update") as [{ rules: unknown }])[0].rules;
const eq = (query: Query, column: string) =>
  query.steps.find(([name, by]) => name === "eq" && by === column)?.[2];

beforeEach(() => {
  vi.resetAllMocks();
  getSession.mockResolvedValue({ data: { session: { user: { email: "priya@example.com" } } } });
  change({});
  read.mockImplementation(() => ({ data: row }));
  update.mockImplementation((query) => {
    if (eq(query, "id") !== "bot-1" || eq(query, "updated_at") !== row.updated_at) {
      return { data: [] };
    }
    change(rulesIn(query));
    return { data: [row] };
  });
  answers.bots = (query) => {
    if (step(query, "update")) return update(query);
    if (step(query, "single")) return read(query);
    return {
      data: [{ id: "bot-1", name: "A Help", store_name: "A", website_url: "https://a.in" }],
    };
  };
});
const open = async () => {
  render(
    <OwnerGate>
      <Rules />
    </OwnerGate>,
  );
  await screen.findByRole("button", { name: "Save" });
};
const box = (name: string) => screen.getByRole<HTMLInputElement>("textbox", { name });
const type = (name: string, value: string) => fireEvent.change(box(name), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const saved = () => screen.findByText("Saved. Visitors get the new answers within a minute.");
const unsaved = () => screen.queryAllByText("Not saved yet. Press Save.").length;
const topics = () => screen.queryAllByRole("listitem").map((item) => item.textContent);

test("a new bot shows the ready-made rules, and nothing that doesn't work yet", async () => {
  await open();
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("How your bot answers");
  const tone = screen.getByRole("group", { name: "How it talks" });
  const radios = within(tone).getAllByRole<HTMLInputElement>("radio");
  // One name makes them one choice.
  expect(radios.map(({ name, checked }) => [name, checked])).toEqual([
    ["tone", true],
    ["tone", false],
  ]);
  // How visitors reach the business stands on top.
  const boxes = screen.getAllByRole<HTMLInputElement>("textbox");
  expect(boxes.map(({ name }) => name).slice(0, 3)).toEqual([
    "whatsappNumber",
    "contactEmail",
    "avoidTopics",
  ]);
  expect(unsaved()).toBe(0);
  expect(screen.getByText("0 of 10 topics")).toBeDefined();
  expect(box("When it doesn't know").value).toBe(
    "I'm not sure about that. You can ask us directly.",
  );
  expect(box("WhatsApp number").value).toBe("");
  expect(screen.getByText("Never make up prices, stock or discounts")).toBeDefined();
  expect(screen.getByText("Always on. You can't turn this off.")).toBeDefined();
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(document.body.textContent).not.toMatch(/leave a message|language|must fill/i);
});

const asks = () =>
  within(screen.getByRole("group", { name: "Ask for name and phone" }))
    .getAllByRole<HTMLInputElement>("radio")
    .map(({ labels, name, checked }) => [labels?.[0]?.textContent, name, checked]);

test("when to ask for a name and phone: ready-made only when it can't answer, and each choice is saved", async () => {
  change({ leadRequired: true, later: { kept: true } });
  await open();
  expect(asks()).toEqual([
    ["Only when it can't answer", "leadMode", true],
    ["At the start", "leadMode", false],
    ["After 3 messages", "leadMode", false],
    ["Never", "leadMode", false],
  ]);
  for (const [name, leadMode] of [
    ["At the start", "start"],
    ["After 3 messages", "after_3"],
    ["Never", "off"],
    ["Only when it can't answer", "when_stuck"],
  ] as const) {
    fireEvent.click(screen.getByRole("radio", { name }));
    expect(unsaved()).toBe(1);
    press("Save");
    await saved();
    expect(row.rules).toEqual({ leadRequired: true, later: { kept: true }, leadMode });
  }
  change({ leadMode: "after_3" });
  cleanup();
  await open();
  expect(asks()[2]).toEqual(["After 3 messages", "leadMode", true]);
});

test("a saved choice that we don't know shows the ready-made one, and other changes leave it alone", async () => {
  change({ leadMode: "at_noon" });
  await open();
  expect(asks()[0]?.[2]).toBe(true);
  type("Business email", "shop@a.example");
  press("Save");
  await saved();
  expect(row.rules).toEqual({ leadMode: "at_noon", contactEmail: "shop@a.example" });
});

test("Enquiry settings leads straight to that choice", async () => {
  const shown = vi.fn();
  Element.prototype.scrollIntoView = shown; // jsdom has none
  await open();
  expect(shown).not.toHaveBeenCalled();
  cleanup();
  location.hash = "#ask";
  await open();
  await waitFor(() => expect(shown).toHaveBeenCalled()); // on a busy computer a moment after the form
  location.hash = "";
  const choice = screen.getByRole("group", { name: "Ask for name and phone" });
  expect(shown.mock.contexts).toEqual([choice]);
  expect(document.activeElement).toBe(choice);
});

test("while loading it says so, and when that fails the owner can try again", async () => {
  let fail = (_: Answer) => {};
  read.mockReturnValue(new Promise((done) => (fail = done)));
  render(
    <OwnerGate>
      <Rules />
    </OwnerGate>,
  );
  await screen.findByRole("heading", { name: "How your bot answers" });
  expect(screen.getByRole("status").textContent).toBe("One moment…");
  // Never forever. The heading can be there before the page asks.
  await waitFor(() =>
    expect(read.mock.lastCall && step(read.mock.lastCall[0], "abortSignal")).toBeDefined(),
  );
  fail({ error: {} });
  expect((await screen.findByRole("alert")).textContent).toBe(
    "We couldn't load this. Check your internet and try again.",
  );
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  read.mockImplementation(() => ({ data: row }));
  press("Try again");
  expect(await screen.findByRole("button", { name: "Save" })).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();
});

test.each([
  ["signed out goes to sign-in", { session: null }, "/signin"],
  ["without a bot goes to setup", { session: { user: {} } }, "/app/setup"],
])("%s", async (_, data, place) => {
  getSession.mockResolvedValue({ data });
  answers.bots = () => ({ data: [] });
  render(
    <OwnerGate>
      <Rules />
    </OwnerGate>,
  );
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith(place));
  expect(screen.queryByText("How your bot answers")).toBeNull();
});

test("what the owner fills in is saved, and shows when the screen opens again", async () => {
  await open();
  fireEvent.click(screen.getByRole("radio", { name: /^Formal/ }));
  type("Topics to avoid", " politics ");
  press("Add topic");
  type("Topics to avoid", "other brands");
  fireEvent.keyDown(box("Topics to avoid"), { key: "Enter" });
  expect(topics()).toEqual(["politics", "other brands"]);
  expect(box("Topics to avoid").value).toBe("");
  expect(update).not.toHaveBeenCalled(); // Enter only adds the topic
  expect(screen.getByRole("button", { name: "Save" })).toBeDefined();
  type("When it doesn't know", "Please call us.");
  type("WhatsApp number", "98765 43210");
  type("Business email", " shop@a.example ");
  expect(unsaved()).toBe(2); // by the topics and by the button
  press("Save");
  expect(unsaved()).toBe(0);
  const busy = screen.getByRole<HTMLButtonElement>("button", { name: "Saving…" });
  expect(busy.closest("fieldset")?.disabled).toBe(true);
  const message = await saved();
  expect(message.getAttribute("role")).toBe("status");
  // Above the button, where the phone's menu can't hide it, and the focus is back.
  expect(message.compareDocumentPosition(busy)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  await waitFor(() => expect(document.activeElement).toBe(busy)); // a moment after the message
  expect(unsaved()).toBe(0);
  const rules = {
    tone: "formal",
    avoidTopics: ["politics", "other brands"],
    unknownReply: "Please call us.",
    whatsappNumber: "+919876543210",
    contactEmail: "shop@a.example",
  };
  expect(row.rules).toEqual(rules);

  cleanup();
  await open();
  expect(screen.getByRole<HTMLInputElement>("radio", { name: /^Formal/ }).checked).toBe(true);
  expect(topics()).toEqual(["politics", "other brands"]);
  expect(box("When it doesn't know").value).toBe("Please call us.");
  expect(box("WhatsApp number").value).toBe("9876543210");
  expect(box("Business email").value).toBe("shop@a.example");
});

test("saving keeps the rules that aren't shown, also those another tab saved meanwhile", async () => {
  change({ leadMode: "off", leaveMessage: "broken", extra: { a: 1 }, tone: "rude" });
  await open();
  expect(screen.getByRole<HTMLInputElement>("radio", { name: /^Friendly/ }).checked).toBe(true);
  change({ leadMode: "start", leadRequired: true, extra: { a: 2 }, contactEmail: "new@a.example" });
  type("WhatsApp number", "9876543210");
  press("Save");
  await saved();
  expect(row.rules).toEqual({
    leadMode: "start",
    leadRequired: true,
    extra: { a: 2 },
    contactEmail: "new@a.example",
    whatsappNumber: "+919876543210",
  });
  expect(box("Business email").value).toBe("new@a.example"); // this tab shows it too now
});

test("a second save doesn't write what the first one saved", async () => {
  await open();
  type("Business email", "old@a.example");
  press("Save");
  await saved();
  change({ contactEmail: "new@a.example" }); // another tab
  type("WhatsApp number", "9876543210");
  press("Save");
  await saved();
  expect(row.rules).toEqual({ contactEmail: "new@a.example", whatsappNumber: "+919876543210" });
});

test("typing a topic and deleting it leaves another tab's topics alone", async () => {
  await open();
  type("Topics to avoid", "pol");
  expect(unsaved()).toBe(1);
  type("Topics to avoid", "");
  expect(unsaved()).toBe(0);
  change({ avoidTopics: ["politics"] });
  type("Business email", "shop@a.example");
  expect(unsaved()).toBe(1); // only by the button: the topics are as saved
  press("Save");
  await saved();
  expect(row.rules).toEqual({ avoidTopics: ["politics"], contactEmail: "shop@a.example" });
  expect(topics()).toEqual(["politics"]);
});

test("a topic that was saved without us knowing can still be taken away", async () => {
  await open();
  type("Topics to avoid", "politics");
  update.mockImplementationOnce((query) => {
    change(rulesIn(query));
    return { error: {} };
  });
  press("Save");
  await screen.findByRole("alert");
  type("Topics to avoid", "");
  press("Save");
  await saved();
  expect(row.rules).toEqual({ avoidTopics: [] });
});

test("a change between reading and saving isn't overwritten", async () => {
  await open();
  type("When it doesn't know", "Please call us.");
  read.mockImplementationOnce(() => {
    const before = row;
    change({ leadMode: "off" });
    return { data: before };
  });
  press("Save");
  expect(await screen.findByRole("alert")).toBeDefined();
  expect(row.rules).toEqual({ leadMode: "off" });
  press("Save");
  await saved();
  expect(row.rules).toEqual({ leadMode: "off", unknownReply: "Please call us." });
});

test.each(["read", "update"])("when saving fails at the %s, what was typed stays", async (at) => {
  await open();
  type("Topics to avoid", "politics");
  type("Business email", "shop@a.example");
  (at === "read" ? read : update).mockReturnValueOnce({ error: {} });
  press("Save");
  expect((await screen.findByRole("alert")).textContent).toBe(
    "We couldn't save your changes. Please try again.",
  );
  const button = screen.getByRole("button", { name: "Save" });
  await waitFor(() => expect(document.activeElement).toBe(button)); // a moment after the message
  expect(box("Topics to avoid").value).toBe("politics");
  expect(box("Business email").value).toBe("shop@a.example");
  expect(row.rules).toEqual({});
  press("Save");
  await saved();
  // A topic that was typed but not added yet counts too.
  expect(row.rules).toEqual({ avoidTopics: ["politics"], contactEmail: "shop@a.example" });
  expect(screen.queryByRole("alert")).toBeNull();
  type("Business email", "");
  expect(screen.queryByText("Saved. Visitors get the new answers within a minute.")).toBeNull(); // no longer true
  expect(unsaved()).toBe(1);
});

test("changing back after the reply got lost saves the old words again", async () => {
  await open();
  type("When it doesn't know", "Please call us.");
  update.mockImplementationOnce((query) => {
    change(rulesIn(query));
    return { error: {} };
  });
  press("Save");
  await screen.findByRole("alert");
  type("When it doesn't know", defaultRules.unknownReply);
  press("Save");
  await saved();
  expect(row.rules).toEqual({ unknownReply: defaultRules.unknownReply });
});

test.each([
  ["9876543210", "+919876543210"],
  ["+91 98765 43210", "+919876543210"],
  ["+91-98765-43210", "+919876543210"],
  ["098765 43210", "+919876543210"],
  ["91 9876543210", "+919876543210"],
  ["0091 98765 43210", "+919876543210"],
  ["\u202a+91 98765\u00a043210\u202c", "+919876543210"], // copied from a phone's contacts
  ["9198765432", "+919198765432"], // a number that starts with 91
  ["091 98765 43210", "+919876543210"],
  ["९८७६५ ४३२१०", "+919876543210"], // Hindi
  ["௯௮௭௬௫ ௪௩௨௧௦", "+919876543210"], // Tamil
  ["＋９１ ９８７６５ ４３２１０", "+919876543210"], // full-width
  ["wa.me/919876543210", "+919876543210"],
  ["https://wa.me/919876543210?text=Hi%205", "+919876543210"],
  ["+1 (415) 555-0100", "+14155550100"], // another country
  ["wa.me/447911123456", "+447911123456"],
  ["  ", null],
])("the WhatsApp number %j is saved as %j", async (typed, number) => {
  await open();
  type("WhatsApp number", typed);
  press("Save");
  await saved();
  expect(row.rules).toEqual({ whatsappNumber: number });
});

test.each([
  [
    "WhatsApp number",
    "98765",
    "Enter all digits. Outside India, start with + and your country code.",
  ],
  [
    "WhatsApp number",
    "5876543210",
    "Enter all digits. Outside India, start with + and your country code.",
  ],
  [
    "WhatsApp number",
    "415 555 0100",
    "Enter all digits. Outside India, start with + and your country code.",
  ],
  [
    "WhatsApp number",
    "98765 43210 Priya",
    "Enter all digits. Outside India, start with + and your country code.",
  ],
  [
    "WhatsApp number",
    "98765 43210 / 98765 43211",
    "Enter all digits. Outside India, start with + and your country code.",
  ],
  [
    "WhatsApp number",
    "98765 43210 ٥",
    "Enter all digits. Outside India, start with + and your country code.",
  ], // a digit we don't read
  [
    "WhatsApp number",
    "wa.me/919876543210 98765",
    "Enter all digits. Outside India, start with + and your country code.",
  ],
  ["Business email", `shop@${"long-name.".repeat(25)}example`, "Use 254 letters or fewer."],
  ["Business email", "priya@", "Enter an email like name@yourbusiness.in"],
  ["When it doesn't know", "  ", "Type something."],
  ["When it doesn't know", "x".repeat(301), "Use 300 letters or fewer."],
  ["Topics to avoid", "x".repeat(61), "Use 60 letters or fewer."],
])("%s: %j isn't saved, and says why", async (name, typed, words) => {
  await open();
  type(name, typed);
  press("Save");
  const field = screen.getByRole("textbox", { name, description: words });
  expect(field.getAttribute("aria-invalid")).toBe("true");
  expect(document.activeElement).toBe(field);
  expect(box(name).value).toBe(typed);
  expect(update).not.toHaveBeenCalled();
  type(name, "9");
  expect(screen.queryByText(words)).toBeNull();
});

test("up to 10 topics, each once, and one can be removed", async () => {
  const ten = Array.from({ length: 10 }, (_, n) => `topic ${n}`);
  change({ avoidTopics: ten });
  await open();
  type("Topics to avoid", "Topic 3");
  press("Add topic");
  expect(topics()).toEqual(ten);
  expect(screen.getByText("“Topic 3” is already on your list.").role).toBe("status");
  expect(unsaved()).toBe(0);
  type("Topics to avoid", "one more");
  press("Add topic");
  expect(screen.getByRole("alert").textContent).toBe("Use 10 topics or fewer.");
  expect(document.activeElement).toBe(box("Topics to avoid"));
  press("Remove topic 0");
  expect(document.activeElement?.textContent).toBe("9 of 10 topics");
  press("Add topic");
  expect(topics()).toEqual([...ten.slice(1), "one more"]);
  expect(screen.getByText("Added “one more”.").role).toBe("status");
  expect(document.activeElement).toBe(box("Topics to avoid"));
});

test("Add topic without a topic says what to do", async () => {
  await open();
  press("Add topic");
  expect(screen.getByRole("alert").textContent).toBe("Type something.");
});

test("near the end it says how many letters are left, and an emoji is one", async () => {
  await open();
  type("When it doesn't know", "x".repeat(249));
  expect(screen.queryByText(/letters/)).toBeNull();
  type("When it doesn't know", "x".repeat(250));
  expect(screen.getByText("50 letters left")).toBeDefined();
  type("Topics to avoid", "x".repeat(61));
  expect(screen.getByText("1 letter too many")).toBeDefined();
  type("Topics to avoid", "😀".repeat(60));
  type("When it doesn't know", "😀".repeat(300));
  expect(screen.getAllByText("0 letters left")).toHaveLength(2);
  press("Save");
  await saved();
});

test("Enter in the topic box doesn't save the form", async () => {
  await open();
  type("Topics to avoid", "politics");
  // False: the browser won't submit the form.
  expect(fireEvent.keyDown(box("Topics to avoid"), { key: "Enter" })).toBe(false);
});

test("Enter that finishes a word on a Hindi keyboard doesn't add it yet", async () => {
  await open();
  type("Topics to avoid", "राजनीति");
  fireEvent.keyDown(box("Topics to avoid"), { key: "Enter", isComposing: true });
  expect(topics()).toEqual([]);
});

test("the sign-in email is offered, never filled in by itself", async () => {
  await open();
  const hint = /so visitors can reach you/;
  expect(screen.getByText(hint)).toBeDefined();
  expect(box("Business email").value).toBe("");
  expect(
    screen.getByRole("textbox", {
      name: "Business email",
      description: "Visitors will see this email and can write to you.",
    }),
  ).toBeDefined();
  press("Use priya@example.com");
  expect(box("Business email").value).toBe("priya@example.com");
  expect(document.activeElement).toBe(box("Business email"));
  expect(screen.queryByRole("button", { name: "Use priya@example.com" })).toBeNull();
  expect(screen.queryByText(hint)).toBeNull();
  type("Business email", "");
  type("WhatsApp number", "9");
  expect(screen.queryByText(hint)).toBeNull();
});

test("saved text stays text", async () => {
  const attack = "<img src=x onerror=alert(1)>";
  change({ avoidTopics: [attack], unknownReply: attack });
  await open();
  expect(topics()).toEqual([attack]);
  expect(document.querySelector("img")).toBeNull();
});

test("Your bot leads here", async () => {
  render(
    <OwnerGate>
      <YourBot />
    </OwnerGate>,
  );
  const link = await screen.findByRole("link", { name: /^How your bot answers/ });
  expect(link.getAttribute("href")).toBe("/app/bot/rules");
});
