import { defaultRules } from "@plugreply/shared/schemas/bot-settings";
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
const topics = () => screen.queryAllByRole("listitem").map((item) => item.textContent);

test("a new bot shows the ready-made rules, and nothing that doesn't work yet", async () => {
  await open();
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("How your bot answers");
  const tone = screen.getByRole("group", { name: "How it talks" });
  expect(within(tone).getByRole<HTMLInputElement>("radio", { name: /^Friendly/ }).checked).toBe(
    true,
  );
  expect(screen.getByText("0 of 10 topics")).toBeDefined();
  expect(box("When it doesn't know").value).toBe(
    "I'm not sure about that. You can ask us directly.",
  );
  expect(box("WhatsApp number").value).toBe("");
  expect(screen.getByText("Never make up prices, stock or discounts")).toBeDefined();
  expect(screen.getByText("Always on. You can't turn this off.")).toBeDefined();
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(document.body.textContent).not.toMatch(/leave a message|language|ask for name/i);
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
  type("When it doesn't know", "Please call us.");
  type("WhatsApp number", "98765 43210");
  type("Business email", " shop@a.example ");
  press("Save");
  const busy = screen.getByRole<HTMLButtonElement>("button", { name: "Saving…" });
  expect(busy.closest("fieldset")?.disabled).toBe(true);
  await saved();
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
    "We couldn't save your changes. Check your internet and try again.",
  );
  expect(box("Topics to avoid").value).toBe("politics");
  expect(box("Business email").value).toBe("shop@a.example");
  expect(row.rules).toEqual({});
  press("Save");
  await saved();
  // A topic that was typed but not added yet counts too.
  expect(row.rules).toEqual({ avoidTopics: ["politics"], contactEmail: "shop@a.example" });
  expect(screen.queryByRole("alert")).toBeNull();
  type("Business email", "");
  expect(screen.queryByText(/^Saved/)).toBeNull(); // no longer true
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
  ["  ", null],
])("the WhatsApp number %j is saved as %j", async (typed, number) => {
  await open();
  type("WhatsApp number", typed);
  press("Save");
  await saved();
  expect(row.rules).toEqual({ whatsappNumber: number });
});

test.each([
  ["WhatsApp number", "98765", "Enter all 10 digits of your number."],
  ["WhatsApp number", "5876543210", "Enter all 10 digits of your number."],
  ["WhatsApp number", "+1 415 555 0100", "Enter all 10 digits of your number."],
  ["WhatsApp number", "98765 43210 Priya", "Enter all 10 digits of your number."],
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
  type("Topics to avoid", "topic 3"); // already there
  press("Add topic");
  expect(topics()).toEqual(ten);
  type("Topics to avoid", "one more");
  press("Add topic");
  expect(screen.getByRole("alert").textContent).toBe("Use 10 topics or fewer.");
  press("Remove topic 0");
  expect(document.activeElement?.textContent).toBe("9 of 10 topics");
  press("Add topic");
  expect(topics()).toEqual([...ten.slice(1), "one more"]);
});

test("Add topic without a topic says what to do", async () => {
  await open();
  press("Add topic");
  expect(screen.getByRole("alert").textContent).toBe("Type something.");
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
  const link = await screen.findByRole("link", { name: "How your bot answers" });
  expect(link.getAttribute("href")).toBe("/app/bot/rules");
});
