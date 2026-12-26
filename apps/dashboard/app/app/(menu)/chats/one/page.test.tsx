import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { OwnerGate } from "../../../../../components/Owner";
import { answers, getSession, type Query, settled, step } from "../../../../../test/fake-db";
import OneChat from "./page";

let address: string;
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/app/chats/one",
  useSearchParams: () => new URLSearchParams(address),
}));
const router = { replace: vi.fn() };
vi.mock("../../../../../lib/supabase", () => import("../../../../../test/fake-db"));

const now = new Date("2026-12-24T10:00:00Z");
const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000).toISOString();
const day = 86_400;
const message = (id: number, role: "visitor" | "bot", content: string, more = {}) => ({
  id,
  role,
  content,
  outcome: role === "bot" ? "answered" : null,
  question_id: role === "bot" ? id - 1 : null,
  source_ids: [] as string[],
  created_at: ago(3 * day - id),
  ...more,
});
let chat: { last_message_at: string } | null;
let messages: ReturnType<typeof message>[];
let lead: object | null;
let sources: object[];
let used: number;
/** The owner's own answer to the question that is corrected. */
let own: { id: string; faq_answer: string }[];
const conversations = vi.fn<(query: Query) => object | Promise<object>>();
const readSources = vi.fn<(query: Query) => object>();
const send = vi.fn();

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
  address = "id=chat-1";
  chat = { last_message_at: ago(3 * day) };
  messages = [message(1, "visitor", "Is COD there?"), message(2, "bot", "Yes.")];
  lead = null;
  sources = [];
  used = 0;
  own = [];
  getSession.mockResolvedValue({ data: { session: { user: { email: "priya@example.com" } } } });
  const bot = { id: "bot-1", name: "A Help", store_name: "a.in", website_url: "https://a.in" };
  answers.bots = () => ({ data: [bot] });
  answers.accounts = () => ({ data: { ...settled, plans: { history_days: 14, max_faqs: 20 } } });
  answers.messages = () => ({ data: messages });
  answers.leads = () => ({ data: lead });
  answers.conversations = conversations;
  conversations.mockImplementation((query) =>
    step(query, "delete") ? { data: [{ id: "chat-1" }] } : { data: chat },
  );
  answers.sources = (query) => {
    if (step(query, "in")) return readSources(query);
    return step(query, "limit") ? { data: own } : { count: used };
  };
  readSources.mockImplementation(() => ({ data: sources }));
  vi.stubGlobal(
    "fetch",
    send.mockImplementation(async () => Response.json({})),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const pass = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));
const press = async (name: string | RegExp, inside = screen.getByRole("main") as HTMLElement) => {
  fireEvent.click(within(inside).getByRole("button", { name }));
  await pass();
};
const pressIn = (title: string, name: string) =>
  press(name, screen.getByRole("dialog", { name: title }));
async function open() {
  render(
    <OwnerGate>
      <main>
        <OneChat />
      </main>
    </OwnerGate>,
  );
  await pass();
}
/** Without the button under an answer. */
const shown = () =>
  screen.getAllByRole("listitem").map((item) => {
    const words = item.cloneNode(true) as HTMLElement;
    for (const button of words.querySelectorAll("button")) button.remove();
    return words.textContent?.replace(/, .*?[ap]m/, ": ");
  });

test("every question and answer, and where each answer came from", async () => {
  const [a, b, c, d, gone] = ["a", "b", "c", "d", "gone"];
  messages = [
    message(1, "visitor", "<img src=x onerror=alert(1)>\nசேலை விலை?"),
    message(2, "bot", "**Yes.** See [our page](https://a.in/cod) or https://a.in/x", {
      source_ids: [gone, b, a, c, d],
    }),
  ];
  const source = { title: null, faq_question: null, url: null, status_reason: null };
  sources = [
    { ...source, id: a, title: "Shipping <b>policy</b>", url: "https://a.in/s" },
    { ...source, id: b, faq_question: "Is COD there?" },
    { ...source, id: c, url: "https://a.in/c" },
    { ...source, id: d, title: "A fourth" },
    { ...source, id: gone, title: "Old page", status_reason: "removed" },
  ];
  await open();
  expect(shown()).toEqual([
    "Visitor: <img src=x onerror=alert(1)>\nசேலை விலை?",
    "Your bot: Yes. See our page (https://a.in/cod) or https://a.in/xFrom: Is COD there?From: Shipping <b>policy</b>From: https://a.in/c",
  ]);
  expect(document.querySelector("img, ol a, ol b")).toBeNull();
  expect(document.querySelector("ol strong")?.textContent).toBe("Yes.");
  expect(step(conversations.mock.calls[0]?.[0] as Query, "select")).toEqual(["last_message_at"]);
  expect(conversations.mock.calls[0]?.[0].steps.slice(1, 4)).toEqual([
    ["eq", "id", "chat-1"],
    ["eq", "bot_id", "bot-1"],
    ["eq", "is_preview", false],
  ]);
  expect(screen.getByRole("link", { name: "All chats" }).getAttribute("href")).toBe("/app/chats");
});

test("very many sources are asked for in parts", async () => {
  messages = Array.from({ length: 50 }, (_, i) =>
    message(i + 1, "bot", "Yes.", { source_ids: [1, 2, 3].map((n) => `${i}-${n}`) }),
  );
  await open();
  const parts = readSources.mock.calls.map(([query]) => step(query, "in")?.[1] as string[]);
  expect(parts.map((ids) => ids.length)).toEqual([100, 50]);
});

test("a chat that is deleted, somebody else's, or no id at all isn't found", async () => {
  chat = null;
  await open();
  const words = "We couldn't find this chat. Old chats are deleted after 14 days.";
  expect(screen.getByRole("alert").textContent).toBe(words);
});

test("something else than an id in the address isn't found either", async () => {
  address = "id=%3Cscript%3E";
  const wrong = () => ({ data: null, error: { code: "22P02" } });
  conversations.mockImplementation(wrong);
  answers.messages = wrong;
  answers.leads = wrong;
  await open();
  expect(screen.getByRole("alert").textContent).toMatch(/^We couldn't find this chat/);
});

test("when loading fails the owner can try again", async () => {
  conversations.mockReturnValueOnce({ error: { code: "" } });
  await open();
  expect(screen.getByRole("alert").textContent).toMatch(/^We couldn't load this chat/);
  await press("Try again");
  expect(shown()).toHaveLength(2);
});

test("the enquiry stands on top, with the ways to answer", async () => {
  const saved = { name: "<b>Priya</b>", phone: "+919876543210", created_at: ago(60) };
  lead = { ...saved, email: "a?subject=x&b@shop.in" };
  await open();
  expect(screen.getByText("<b>Priya</b>")).toBeDefined();
  expect(screen.getByText("98765 43210")).toBeDefined();
  expect(screen.getByRole("link", { name: "Reply on WhatsApp" }).getAttribute("href")).toBe(
    "https://wa.me/919876543210",
  );
  expect(screen.getByRole("link", { name: "Send an email" }).getAttribute("href")).toBe(
    "mailto:a%3Fsubject%3Dx%26b@shop.in",
  );
});

test("an enquiry with only an email has only that button, also without a question", async () => {
  lead = { name: null, phone: null, email: "priya@shop.in", created_at: ago(60) };
  messages = [];
  await open();
  expect(screen.getByText("No name")).toBeDefined();
  expect(screen.queryByRole("link", { name: "Reply on WhatsApp" })).toBeNull();
  expect(screen.getByRole("link", { name: "Send an email" })).toBeDefined();
  expect(screen.getByText("This visitor didn't ask anything.")).toBeDefined();
});

const unknown = () => [
  message(1, "visitor", "Do you ship to Leh?"),
  message(2, "bot", "I'm not sure.", { outcome: "not_found" }),
  message(3, "visitor", "And now?"),
  message(4, "bot", "Please write to us.", { outcome: "ai_unavailable" }),
];

test("where the bot didn't know, the owner adds an answer with the question filled in", async () => {
  messages = unknown();
  await open();
  expect(screen.getAllByText("Couldn't answer")).toHaveLength(1);
  await press("Add an answer: Do you ship to Leh?");
  const box = (name: string) => screen.getByRole("textbox", { name }) as HTMLInputElement;
  expect(box("Question").value).toBe("Do you ship to Leh?");
  fireEvent.change(box("Answer"), { target: { value: "Yes, in 9 days." } });
  await pressIn("Add an answer", "Not now");
  await press("Add an answer: Do you ship to Leh?");
  expect(box("Answer").value).toBe("Yes, in 9 days.");
  await pressIn("Add an answer", "Save answer");
  const [path, init] = send.mock.calls[0] ?? [];
  expect(path).toBe("/api/bots/bot-1/faqs");
  expect(JSON.parse(init.body)).toMatchObject({
    question: "Do you ship to Leh?",
    answer: "Yes, in 9 days.",
  });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement?.textContent).toBe(
    "Saved. Your bot will use this answer within a minute.",
  );
  expect(screen.queryByRole("button", { name: /Add an answer/ })).toBeNull();
});

test("what the visitor told about themselves isn't filled in, and the box warns about the rest", async () => {
  messages = unknown();
  const content = "I'm Priya,\ncall ९८७६५ ४३२१० or priya@shop.in. Leh?";
  messages[0] = message(1, "visitor", content);
  await open();
  await press(/^Add an answer/);
  const box = screen.getByRole("textbox", { name: "Question" }) as HTMLInputElement;
  expect(box.value).toBe("I'm Priya, call or. Leh?");
  expect(
    screen.getByText("Other visitors can see this question. Take out names and numbers."),
  ).toBeDefined();
});

test("an answer that is wrong can be corrected, and the owner knows that this visitor isn't told", async () => {
  messages = [
    message(1, "visitor", "Hello"),
    message(2, "bot", "Happy to help!"),
    message(3, "visitor", "<b>Guarantee</b>?\nI'm at priya@shop.in"),
    message(4, "bot", "No accident will ever happen."),
    ...unknown().map((one) => ({ ...one, id: one.id + 4, question_id: one.question_id && 5 })),
  ];
  await open();
  // Not under the greeting, nor where the bot didn't know or our AI was away.
  expect(screen.getAllByRole("button", { name: /^Correct this answer/ })).toHaveLength(1);
  await press(/^Correct this answer/);
  const box = within(screen.getByRole("dialog", { name: "Add an answer" }));
  const field = (name: string) => box.getByRole<HTMLInputElement>("textbox", { name });
  expect(field("Question").value).toBe("<b>Guarantee</b>? I'm at");
  expect(document.querySelector("ol b, dialog b")).toBeNull();
  expect(box.getByText(/^Your new answer isn't sent to the visitor in this chat\./)).toBeDefined();
  fireEvent.change(field("Answer"), { target: { value: "One year, on every job." } });
  await pressIn("Add an answer", "Save answer");
  expect(JSON.parse(send.mock.calls[0]?.[1].body)).toMatchObject({
    question: "<b>Guarantee</b>? I'm at",
    answer: "One year, on every job.",
  });
  expect(document.activeElement?.textContent).toBe(
    "Saved for the next visitors. Your bot learns it within a minute. It isn't sent to the visitor in this chat.",
  );
  expect(shown()[3]).toContain("No accident will ever happen."); // what was said stays
});

test("a wrong answer that came from the owner's own words opens those", async () => {
  own = [{ id: "11111111-1111-4111-8111-111111111111", faq_answer: "Yes, always." }];
  used = 20;
  await open();
  await press("Correct this answer: Is COD there?");
  await pressIn("Change this answer", "Save answer");
  expect(JSON.parse(send.mock.calls[0]?.[1].body)).toEqual({
    sourceId: own[0]?.id,
    question: "Is COD there?",
    answer: "Yes, always.",
  });
});

test("an answer that is saved while the chat loads isn't missed", async () => {
  messages = unknown().slice(0, 1);
  conversations.mockImplementationOnce(async () => {
    const before = chat;
    await Promise.resolve();
    chat = { last_message_at: ago(-1) };
    messages = unknown().slice(0, 2);
    return { data: before };
  });
  answers.messages = vi.fn(() => ({ data: messages }));
  await open();
  expect(shown()).toHaveLength(2);
});

test("a full plan says so before anyone types", async () => {
  messages = unknown();
  used = 20;
  await open();
  expect(screen.getByText(/^Your plan is full/)).toBeDefined();
  expect(screen.getByRole("link", { name: "See plans" })).toBeDefined();
  expect(screen.queryByRole("button", { name: /Add an answer/ })).toBeNull();
});

test("a question that comes now shows by itself", async () => {
  await open();
  await pass(3000);
  expect(shown()).toHaveLength(2);
  messages.push(message(3, "visitor", "One more"));
  chat = { last_message_at: ago(-3) };
  await pass(3000);
  expect(shown()).toHaveLength(3);
  chat = null; // deleted on another phone: what the owner reads stays
  await pass(3000);
  expect(shown()).toHaveLength(3);
});

const deletes = () => conversations.mock.calls.filter(([query]) => step(query, "delete"));

test("deleting asks first, and the enquiry stays", async () => {
  lead = { name: "Priya", phone: "+919876543210", email: null, created_at: ago(60) };
  await open();
  await press("Delete this chat");
  expect(screen.getByRole("dialog").textContent).toContain("The enquiry stays in Enquiries.");
  await pressIn("Delete this chat?", "Keep it");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(deletes()).toHaveLength(0);
  await press("Delete this chat");
  await pressIn("Delete this chat?", "Delete chat");
  expect(deletes()[0]?.[0].steps.slice(0, 3)).toEqual([
    ["delete"],
    ["eq", "id", "chat-1"],
    ["select", "id"],
  ]);
  expect(router.replace).toHaveBeenCalledWith("/app/chats", { scroll: false });
});

const tooNew = "You can delete this chat 24 hours after its last message.";

test("a chat of the last 24 hours can't be deleted yet", async () => {
  chat = { last_message_at: ago(day - 60) };
  await open();
  await press("Delete this chat");
  expect(screen.getByText(tooNew)).toBeDefined();
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("when the visitor wrote meanwhile, nothing is deleted and it says why", async () => {
  await open();
  await press("Delete this chat");
  conversations.mockImplementation((query) => ({
    data: step(query, "delete") ? [] : { last_message_at: ago(1) },
  }));
  await pressIn("Delete this chat?", "Delete chat");
  expect(screen.getByText(tooNew)).toBeDefined();
  expect(router.replace).not.toHaveBeenCalled();
});

test("when deleting fails the question stays, and a lost reply is no problem", async () => {
  await open();
  await press("Delete this chat");
  conversations.mockReturnValueOnce({ error: { code: "" } });
  await pressIn("Delete this chat?", "Delete chat");
  expect(screen.getByRole("alert").textContent).toMatch(/^That didn't work/);
  // It was deleted all the same: now nothing is left to delete.
  conversations.mockImplementation((query) => ({ data: step(query, "delete") ? [] : null }));
  await pressIn("Delete this chat?", "Delete chat");
  expect(router.replace).toHaveBeenCalled();
});
