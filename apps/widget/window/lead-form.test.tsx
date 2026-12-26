import { createRequire } from "node:module";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/preact";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const key = `pk_${"a1".repeat(18)}`;
const site = "https://priya.example";
const chatId = "11111111-1111-4111-8111-111111111111";
const consent = (name = "Priya Sarees") =>
  `By sharing, you agree that ${name} may contact you about your question.`;
const config = { name: "Priya Help", storeName: "Priya Sarees", suggestedQuestions: ["Prices?"] };
const contact = { whatsapp: null, email: "mailto:hi@priya.example" };
const intro = "Want us to contact you? Leave your phone number or email.";

type Answer = (body: Record<string, unknown>, headers: Record<string, string>) => unknown;
const session = vi.fn<Answer>();
const messages = vi.fn<Answer>();
const leads = vi.fn<Answer>();
const shown = vi.fn();
let listeners: [string, EventListener][] = [];
let online = true;
let phone = false;

const refuse = (status: number, code: string, fields?: Record<string, string>) =>
  Response.json({ error: { code, message: "Words of our server.", fields } }, { status });
const opened = (more = {}, token = "pass-1") =>
  Response.json({ token, expiresAt: "", conversationId: chatId, history: [], ...more });
const offer = (when: string, name?: string) => ({
  leadForm: { when, consentText: consent(name) },
});
const events = (...all: [string, unknown][]) =>
  new Response(
    all.map(([name, data]) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`).join(""),
  );
const answer = () => events(["delta", { text: "In 3 days." }], ["done", {}]);
const stuck = () =>
  events(["fallback", { reason: "not_found", text: "I'm not sure.", contact }], ["done", {}]);

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  online = true;
  phone = false;
  localStorage.clear();
  session.mockReset().mockImplementation(() => opened(offer("when_stuck")));
  messages.mockReset().mockImplementation(({ text }) => (text === "Cars?" ? stuck() : answer()));
  shown.mockReset();
  leads.mockReset().mockImplementation(() => Response.json({ saved: true }));
  type Init = { body: string; headers: Record<string, string>; signal: AbortSignal };
  vi.stubGlobal("fetch", (path: string, init: Init) => {
    const doors: Record<string, Answer> = {
      "/api/v1/session": session,
      "/api/v1/messages": messages,
      "/api/v1/leads": leads,
    };
    return new Promise((answered, fail) => {
      init.signal.addEventListener("abort", () => fail(init.signal.reason));
      Promise.resolve(doors[path]?.(JSON.parse(init.body), init.headers)).then(answered, fail);
    });
  });
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("coarse") && phone,
    addEventListener() {},
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
  vi.spyOn(document, "hasFocus").mockReturnValue(true);
  Element.prototype.scrollIntoView = shown; // jsdom has none
  vi.spyOn(window, "postMessage").mockImplementation(() => {});
  window.turnstile = {
    render: (_box: unknown, options: { callback: (token: string) => void }) => {
      options.callback("human-token");
      return "id";
    },
    remove() {},
  } as never;
  // Cloudflare's script is there at once.
  vi.spyOn(document.head, "append").mockImplementation(((script: HTMLScriptElement) =>
    script.onload?.(new Event("load"))) as never);
  const add = window.addEventListener.bind(window);
  vi.spyOn(window, "addEventListener").mockImplementation((name: string, listener: unknown) => {
    listeners.push([name, listener as EventListener]);
    add(name, listener as EventListener);
  });
});
function leave() {
  for (const [name, listener] of listeners) window.removeEventListener(name, listener);
  listeners = [];
}
afterEach(() => {
  leave();
  delete window.turnstile;
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

/** Loads the window anew, as after a page change. */
async function open({ preview = "false", ...more } = {}) {
  leave();
  document.body.innerHTML = `<div id="app" data-key="${key}" data-turnstile="k" data-preview="${preview}"></div>`;
  vi.resetModules();
  const asked = session.mock.calls.length;
  await import("./main");
  const data = { type: "pr:init", v: 1, pageUrl: `${site}/`, open: true, config, ...more };
  await act(() => {
    window.dispatchEvent(new MessageEvent("message", { data, origin: site, source: window }));
  });
  await waitFor(() => expect(session.mock.calls.length).toBe(asked + 1));
  await settle();
}
/** What is on its way arrives. */
const settle = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(20);
  });
const box = (name: string) => screen.getByRole<HTMLInputElement>("textbox", { name });
const question = () => box("Type your question");
const type = (name: string, value: string) => fireEvent.input(box(name), { target: { value } });
/** As a browser does it: the button that is pressed has the cursor. */
function press(name: string) {
  const button = screen.getByRole("button", { name });
  button.focus();
  fireEvent.click(button);
}
const form = () => screen.queryByRole("form", { name: intro });
const thanks = () => screen.queryByText("Thank you. Priya Sarees has your details now.");
async function ask(text: string) {
  const before = messages.mock.calls.length;
  type("Type your question", text);
  await waitFor(() =>
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Send" }).disabled).toBe(false),
  );
  fireEvent.keyDown(question(), { key: "Enter" });
  await waitFor(() => expect(messages.mock.calls.length).toBeGreaterThan(before));
  await settle();
}
async function sendForm(phone = "98765 43210") {
  type("Phone number", phone);
  press("Send my details");
  await settle();
}
/** The messages and the form, from top to bottom. */
const order = () =>
  [...screen.getByRole("log").querySelectorAll(".visitor, .bot:not(.welcome), .lead")].map(
    (part) => (part.className === "lead" ? "FORM" : part.textContent),
  );

// ---- When it comes ----

test("only when it can't answer: under that answer and its buttons, and later under the newest one", async () => {
  await open();
  await ask("Delivery?");
  expect(form()).toBeNull();
  await ask("Cars?");
  expect(order()).toEqual(["Delivery?", "In 3 days.", "Cars?", "I'm not sure.", "FORM"]);
  const button = screen.getByRole("link", { name: "Send an email" });
  expect(button.compareDocumentPosition(form() as HTMLElement)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  );
  await ask("Prices?");
  expect(order().slice(4)).toEqual(["FORM", "Prices?", "In 3 days."]);
  await ask("Cars?");
  expect(order().filter((part) => part === "FORM")).toHaveLength(1);
  expect(order().at(-1)).toBe("FORM");
});

test("it doesn't come under an answer that isn't finished", async () => {
  let finish = () => {};
  messages.mockImplementation(() => {
    const body = new ReadableStream({
      start(stream) {
        const add = (name: string, data: unknown) =>
          stream.enqueue(
            new TextEncoder().encode(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`),
          );
        add("fallback", { reason: "not_found", text: "I'm not sure.", contact });
        finish = () => {
          add("done", {});
          stream.close();
        };
      },
    });
    return new Response(body);
  });
  await open();
  await ask("Cars?");
  screen.getByText("I'm not sure.");
  expect(form()).toBeNull();
  finish();
  await settle();
  expect(form()).not.toBeNull();
});

test("at the start: under the welcome and the questions, and the cursor isn't in it", async () => {
  session.mockImplementation(() => opened(offer("start")));
  await open();
  const log = screen.getByRole("log");
  expect([...log.children].map(({ className }) => className)).toEqual([
    "bot welcome",
    "questions",
    "card",
  ]);
  expect(document.activeElement).toBe(question());
  // Nobody has to fill it in.
  await ask("Delivery?");
  expect(order()).toEqual(["FORM", "Delivery?", "In 3 days."]);
});

test("after 3 messages: under the third answer, and there it stays", async () => {
  session.mockImplementation(() => opened(offer("after_3")));
  await open();
  await ask("One?");
  await ask("Cars?");
  expect(form()).toBeNull();
  await ask("Three?");
  expect(order().at(-1)).toBe("FORM");
  await ask("Four?");
  expect(order().slice(-3)).toEqual(["FORM", "Four?", "In 3 days."]);
});

test("the earlier messages of the chat count too, after a page change", async () => {
  const history = ["One?", "Two?"].flatMap((text, i) => [
    { id: `q${i}`, role: "visitor", text, createdAt: "" },
    { id: `a${i}`, role: "bot", text: "Yes.", createdAt: "" },
  ]);
  session.mockImplementation(() => opened({ ...offer("after_3"), history }));
  await open();
  expect(form()).toBeNull();
  await ask("Three?");
  expect(order().at(-1)).toBe("FORM");
  session.mockImplementation(() =>
    opened({ ...offer("when_stuck"), history: [...history, { ...history[1], id: "x", contact }] }),
  );
  await open();
  expect(order().at(-1)).toBe("FORM");
});

test.each([
  ["never, or a server from before", {}],
  ["a time that this window doesn't know", offer("at_noon")],
  ["null", { leadForm: null }],
])("no form: %s", async (_, more) => {
  session.mockImplementation(() => opened(more));
  await open();
  for (const text of ["Cars?", "Two?", "Three?", "Cars?"]) await ask(text);
  expect(form()).toBeNull();
});

test("no form in a try-out, whatever comes", async () => {
  session.mockImplementation(() => opened(offer("start")));
  await open({ preview: "true", accessToken: "owner" } as object);
  await ask("Cars?");
  expect(form()).toBeNull();
});

// ---- Skip, and after sending ----

test("Skip: it doesn't come again in this chat, also after a page change", async () => {
  await open();
  await ask("Cars?");
  type("Phone number", "98765");
  press("Skip");
  expect(form()).toBeNull();
  expect(document.activeElement).toBe(question());
  await ask("Cars?");
  expect(form()).toBeNull();
  await open();
  await ask("Cars?");
  expect(form()).toBeNull();
  expect(leads).not.toHaveBeenCalled();
});

test("the next chat has its own form: a day later, after a full chat, or when our server began a new one", async () => {
  session.mockImplementation(() => opened(offer("start")));
  await open();
  press("Skip");
  vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000 + 1);
  await open();
  expect(form()).not.toBeNull();

  press("Skip");
  messages.mockResolvedValueOnce(refuse(409, "CHAT_TOO_LONG"));
  await ask("Number 31");
  press("Start a new chat");
  await settle();
  expect(form()).not.toBeNull();

  press("Skip");
  const conversationId = "22222222-2222-4222-8222-222222222222";
  session.mockImplementation(() => opened({ ...offer("start"), conversationId }));
  await open();
  expect(form()).not.toBeNull();
});

test("Skip, and then a later pass begins a new chat: that one has its form, here and after a page change", async () => {
  await open();
  await ask("Cars?");
  press("Skip");
  messages.mockResolvedValueOnce(refuse(401, "SESSION_EXPIRED"));
  const conversationId = "22222222-2222-4222-8222-222222222222";
  session.mockImplementation(() => opened({ ...offer("when_stuck"), conversationId }, "pass-2"));
  await ask("Cars?");
  expect(order().at(-1)).toBe("FORM");
  await open();
  await ask("Cars?");
  expect(form()).not.toBeNull();
});

test("sent, and then a later pass begins a new chat: the thanks stay on the screen", async () => {
  await open();
  await ask("Cars?");
  await sendForm();
  messages.mockResolvedValueOnce(refuse(401, "SESSION_EXPIRED"));
  const conversationId = "22222222-2222-4222-8222-222222222222";
  session.mockImplementation(() => opened({ ...offer("when_stuck"), conversationId }, "pass-2"));
  await ask("Cars?");
  expect(thanks()).not.toBeNull();
  expect(form()).toBeNull();
  await open();
  await ask("Cars?");
  expect(form()).not.toBeNull();
});

test("a new chat while the form of the old one is being sent: the details never get into the new one", async () => {
  let old = (_: Response) => {};
  leads.mockReturnValueOnce(new Promise<Response>((done) => (old = done)));
  await open();
  await ask("Cars?");
  await sendForm();
  messages.mockResolvedValueOnce(refuse(409, "CHAT_TOO_LONG"));
  await ask("Number 31");
  const conversationId = "22222222-2222-4222-8222-222222222222";
  session.mockImplementation(() => opened({ ...offer("start"), conversationId }, "pass-2"));
  press("Start a new chat");
  await settle();
  old(refuse(401, "SESSION_EXPIRED"));
  await settle();
  expect(leads.mock.calls.map(([, { authorization }]) => authorization)).toEqual(["Bearer pass-1"]);
  expect(session).toHaveBeenCalledTimes(2);
  expect(thanks()).toBeNull();
  expect(form()).not.toBeNull();
});

test("a pass for the old chat that comes late doesn't bring the old chat back", async () => {
  await open();
  await ask("Cars?");
  messages.mockResolvedValueOnce(refuse(409, "CHAT_TOO_LONG"));
  await ask("Number 31");
  let late = (_: Response) => {};
  leads.mockResolvedValueOnce(refuse(401, "SESSION_EXPIRED"));
  session.mockReturnValueOnce(new Promise<Response>((done) => (late = done)));
  await sendForm();
  const conversationId = "22222222-2222-4222-8222-222222222222";
  session.mockImplementation(() => opened({ ...offer("start"), conversationId }, "pass-3"));
  press("Start a new chat");
  await settle();
  late(opened(offer("when_stuck"), "pass-2"));
  await settle();
  // They belong to the old chat, and its own pass saves them there.
  expect(leads.mock.calls[1]?.[1].authorization).toBe("Bearer pass-2");
  expect(thanks()).toBeNull();
  expect(form()).not.toBeNull();
  expect(JSON.parse(localStorage.getItem(`bellreply:${key}`) ?? "").conversationId).toBe(
    conversationId,
  );
});

test("skipped in another tab: this one doesn't bring it back", async () => {
  await open();
  const place = `bellreply:${key}`;
  const other = JSON.parse(localStorage.getItem(place) ?? "");
  localStorage.setItem(place, JSON.stringify({ ...other, noForm: true }));
  await ask("Cars?");
  expect(form()).toBeNull();
  expect(JSON.parse(localStorage.getItem(place) ?? "").noForm).toBe(true);
});

test("sent: the thanks take its place, the cursor is back, and it never comes again", async () => {
  await open();
  await ask("Cars?");
  type("Name (optional)", "प्रिया <b>R</b>");
  type("Email", "priya@example.com");
  await sendForm("+91 98765 43210");
  expect(leads).toHaveBeenCalledExactlyOnceWith(
    {
      name: "प्रिया <b>R</b>",
      phone: "+91 98765 43210",
      email: "priya@example.com",
      consentText: consent(),
      consent: true,
    },
    { "content-type": "application/json", authorization: "Bearer pass-1" },
  );
  expect(thanks()).not.toBeNull();
  expect(form()).toBeNull();
  expect(document.activeElement).toBe(question());
  await ask("Cars?");
  expect(form()).toBeNull();
  // Where it was, not at the end.
  expect(order().slice(2)).toEqual([thanks()?.textContent, "Cars?", "I'm not sure."]);
  await open();
  await ask("Cars?");
  expect(form()).toBeNull();
});

test("on a phone the cursor goes to the title, so the keyboard doesn't come up", async () => {
  phone = true;
  await open();
  await ask("Cars?");
  await sendForm();
  expect(thanks()).not.toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("heading"));
});

test("nothing for axe to complain about, with everything wrong", async () => {
  // axe-core comes with the browser tests' @axe-core/playwright.
  const near = createRequire(createRequire(import.meta.url).resolve("@axe-core/playwright"));
  document.documentElement.lang = "en";
  document.title = "Chat";
  await open();
  await ask("Cars?");
  type("Email", "priya");
  await sendForm("98");
  vi.useRealTimers();
  // jsdom draws nothing, so colours can't be checked here.
  const rules = { "color-contrast": { enabled: false } };
  const { violations } = await near("axe-core").run(document, { rules });
  expect(violations).toEqual([]);
});

test("a business name with signs of its own is only text", async () => {
  const storeName = "A $& <img src=x onerror=alert(1)>";
  await open({ config: { ...config, storeName } } as object);
  await ask("Cars?");
  await sendForm();
  screen.getByText(`Thank you. ${storeName} has your details now.`);
  expect(document.querySelector("img")).toBeNull();
});

test("nothing that was typed is kept in the browser, stands in an address, or goes to the bot", async () => {
  leads.mockImplementationOnce(() => refuse(500, "INTERNAL"));
  await open();
  await ask("Cars?");
  type("Name (optional)", "Kavitha");
  type("Email", "kavitha@example.com");
  await sendForm("9876543210");
  for (const input of document.querySelectorAll("input")) expect(input.name).toBe("");
  await sendForm("9876543210");
  expect(thanks()).not.toBeNull();
  await ask("Delivery?");
  const elsewhere = [{ ...localStorage }, location.href, session.mock.calls, messages.mock.calls];
  expect(JSON.stringify(elsewhere)).not.toMatch(/kavitha|98765/i);
});

test("a number of another country is sent, and the box says how to write it", async () => {
  await open();
  await ask("Cars?");
  screen.getByRole("textbox", {
    name: "Phone number",
    description: "With country code if outside India, like +44.",
  });
  await sendForm("+44 7911 123456");
  expect(leads.mock.calls[0]?.[0]).toMatchObject({ phone: "+44 7911 123456" });
  expect(thanks()).not.toBeNull();
});

// ---- What is wrong ----

test.each([
  ["", "", "Phone number", "Fill in your phone number or your email."],
  [
    "98765",
    "",
    "Phone number",
    "Enter all digits. Outside India, start with + and your country code.",
  ],
  [
    "98765",
    "priya@example.com",
    "Phone number",
    "Enter all digits. Outside India, start with + and your country code.",
  ],
  [
    "5876543210",
    "",
    "Phone number",
    "Enter all digits. Outside India, start with + and your country code.",
  ],
  ["9876543210", "priya@", "Email", "Enter an email like name@gmail.com"],
  ["", "priya example.com", "Email", "Enter an email like name@gmail.com"],
  ["", `${"p".repeat(250)}@a.in`, "Email", "Enter an email like name@gmail.com"],
])(
  "phone %j and email %j: said at the box, and what was typed stays",
  async (number, email, name, words) => {
    await open();
    await ask("Cars?");
    type("Name (optional)", "Priya");
    type("Email", email);
    await sendForm(number);
    const wrong = screen.getByRole("textbox", { name, description: words });
    expect(wrong.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(wrong);
    expect(screen.getByRole("alert").textContent).toBe(words);
    expect(box("Name (optional)").value).toBe("Priya");
    expect([box("Phone number").value, box("Email").value]).toEqual([number, email]);
    expect(leads).not.toHaveBeenCalled();
    type(name, "9");
    expect(screen.queryByRole("alert")).toBeNull();
  },
);

test("two wrong boxes: mending the first leaves the cursor there", async () => {
  await open();
  await ask("Cars?");
  type("Email", "priya");
  await sendForm("98");
  expect(screen.getAllByRole("alert")).toHaveLength(2);
  expect(document.activeElement).toBe(box("Phone number"));
  type("Phone number", "987");
  expect(document.activeElement).toBe(box("Phone number"));
  expect(screen.getAllByRole("alert")).toHaveLength(1);
});

test("the phone fills in all boxes at once: nothing gets lost", async () => {
  await open();
  await ask("Cars?");
  const known = { "Name (optional)": "Priya", "Phone number": "9876543210", Email: "p@a.in" };
  const boxes = Object.entries(known).map(([name, value]) => [box(name), value] as const);
  for (const [input, value] of boxes) {
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
  await settle();
  press("Send my details");
  await settle();
  expect(leads.mock.calls[0]?.[0]).toMatchObject({
    name: "Priya",
    phone: "9876543210",
    email: "p@a.in",
  });
});

test("an email is an answer to 'phone or email' too", async () => {
  await open();
  await ask("Cars?");
  await sendForm("");
  type("Email", "p");
  expect(screen.queryByRole("alert")).toBeNull();
});

test("what only our server finds wrong stands at its box too", async () => {
  leads.mockResolvedValueOnce(
    refuse(400, "VALIDATION_FAILED", { name: "Use 80 letters or fewer." }),
  );
  await open();
  await ask("Cars?");
  await sendForm();
  const name = screen.getByRole("textbox", { description: "Use 80 letters or fewer." });
  expect(document.activeElement).toBe(name);
});

const notSent = "We couldn’t send your details. Please try again.";
const later = "We can’t take your details right now. Please try again later.";
test.each([
  ["our server is in trouble", () => refuse(500, "INTERNAL"), notSent],
  ["the connection breaks", () => Promise.reject(new TypeError("Failed to fetch")), notSent],
  ["something without a box", () => refuse(400, "VALIDATION_FAILED", { consent: "?" }), notSent],
  ["too many tries, or 100 in a day", () => refuse(429, "TOO_SOON"), later],
  [
    "too fast",
    () => refuse(429, "RATE_LIMITED"),
    "You’re sending messages quickly. Please wait a moment.",
  ],
  [
    "the bot is switched off",
    () => refuse(404, "BOT_NOT_FOUND"),
    "This chat isn’t available right now.",
  ],
])(
  "%s: said above the sentence, what was typed stays, and the chat goes on",
  async (_, fails, words) => {
    leads.mockImplementationOnce(fails);
    await open();
    await ask("Cars?");
    type("Name (optional)", "Priya");
    await sendForm();
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe(words);
    // The sentence stays right above the button.
    expect(alert.nextElementSibling?.textContent).toBe(consent());
    expect(alert.nextElementSibling?.nextElementSibling?.textContent).toBe("Send my detailsSkip");
    expect(shown.mock.contexts).toEqual([screen.getByRole("button", { name: "Send my details" })]);
    expect([box("Name (optional)").value, box("Phone number").value]).toEqual([
      "Priya",
      "98765 43210",
    ]);
    screen.getByText("Replies instantly"); // the chat itself has no problem
    await ask("Delivery?");
    screen.getByText("In 3 days.");
    press("Send my details");
    await settle();
    expect(thanks()).not.toBeNull();
  },
);

test("a server that never answers: after 20 seconds the visitor can press again", async () => {
  leads.mockImplementationOnce(() => new Promise(() => {}));
  await open();
  await ask("Cars?");
  await sendForm();
  const button = screen.getByRole("button", { name: "Sending…" });
  expect(button.getAttribute("aria-disabled")).toBe("true");
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Skip" }).disabled).toBe(true);
  fireEvent.click(button);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(20_100);
  });
  expect(leads).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("alert").textContent).toBe(notSent);
  screen.getByRole("button", { name: "Send my details" });
});

test("an old pass and a server that hangs: 20 seconds in all, and nothing is sent after that", async () => {
  const seconds = (n: number) =>
    act(async () => void (await vi.advanceTimersByTimeAsync(n * 1000)));
  let late = (_: Response) => {};
  leads.mockImplementationOnce(async () => {
    await new Promise((done) => setTimeout(done, 12_000));
    return refuse(401, "SESSION_EXPIRED");
  });
  await open();
  await ask("Cars?");
  session.mockReturnValueOnce(new Promise<Response>((done) => (late = done)));
  await sendForm();
  await seconds(19);
  screen.getByRole("button", { name: "Sending…" });
  await seconds(1.1);
  expect(screen.getByRole("alert").textContent).toBe(notSent);
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Skip" }).disabled).toBe(false);
  late(opened(offer("when_stuck"), "pass-2"));
  await settle();
  expect(leads).toHaveBeenCalledTimes(1);
  press("Send my details");
  await settle();
  expect(leads.mock.calls[1]?.[1].authorization).toBe("Bearer pass-2");
  expect(thanks()).not.toBeNull();
});

test("offline: it says so and sends nothing by itself", async () => {
  await open();
  await ask("Cars?");
  online = false;
  act(() => void window.dispatchEvent(new Event("offline")));
  await sendForm();
  const words = "You’re offline. Please check your internet.";
  expect(screen.getByRole("alert").textContent).toBe(words);
  online = true;
  act(() => void window.dispatchEvent(new Event("online")));
  await settle();
  expect(screen.queryByText(words)).toBeNull();
  expect(leads).not.toHaveBeenCalled();
  expect(box("Phone number").value).toBe("98765 43210");
  await sendForm();
  expect(thanks()).not.toBeNull();
});

// ---- An old pass ----

test("an old pass, the same sentence: a new one, and it is sent again by itself", async () => {
  leads.mockResolvedValueOnce(refuse(401, "SESSION_EXPIRED"));
  await open();
  await ask("Cars?");
  session.mockImplementation(() => opened(offer("when_stuck"), "pass-2"));
  await sendForm();
  expect(session).toHaveBeenCalledTimes(2);
  expect(leads.mock.calls.map(([, { authorization }]) => authorization)).toEqual([
    "Bearer pass-1",
    "Bearer pass-2",
  ]);
  expect(leads.mock.calls[0]?.[0]).toEqual(leads.mock.calls[1]?.[0]);
  expect(thanks()).not.toBeNull();
});

test("an old pass, twice: it stops, and the visitor can press again", async () => {
  leads.mockImplementation(() => refuse(401, "SESSION_EXPIRED"));
  await open();
  await ask("Cars?");
  await sendForm();
  expect(leads).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("alert").textContent).toBe(notSent);
});

const changed = "The next line has changed. Please read it, and press the button again.";
test("an old pass, and the business was renamed: the visitor reads the new sentence and presses again", async () => {
  leads.mockResolvedValueOnce(refuse(401, "SESSION_EXPIRED"));
  await open();
  await ask("Cars?");
  session.mockImplementation(() => opened(offer("when_stuck", "Priya Silks"), "pass-2"));
  await sendForm();
  expect(leads).toHaveBeenCalledTimes(1);
  expect(thanks()).toBeNull();
  const alert = screen.getByRole("alert");
  expect(alert.textContent).toBe(changed);
  expect(alert.nextElementSibling?.textContent).toBe(consent("Priya Silks"));
  expect(screen.queryByText(consent())).toBeNull();
  expect(box("Phone number").value).toBe("98765 43210");
  press("Send my details");
  await settle();
  expect(leads.mock.calls[1]).toEqual([
    expect.objectContaining({ consentText: consent("Priya Silks") }),
    expect.objectContaining({ authorization: "Bearer pass-2" }),
  ]);
  expect(thanks()).not.toBeNull();
});

test("an old pass, and the form was turned off: nothing is sent, what was typed stays", async () => {
  leads.mockResolvedValueOnce(refuse(401, "SESSION_EXPIRED"));
  await open();
  await ask("Cars?");
  session.mockImplementation(() => opened({}, "pass-2"));
  await sendForm();
  expect(leads).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("alert").textContent).toBe(later);
  expect(box("Phone number").value).toBe("98765 43210");
});

test("a question got the new pass: the sentence on screen isn't swapped before the visitor presses", async () => {
  await open();
  await ask("Cars?");
  messages.mockResolvedValueOnce(refuse(401, "SESSION_EXPIRED"));
  session.mockImplementation(() => opened(offer("when_stuck", "Priya Silks"), "pass-2"));
  await ask("Delivery?");
  screen.getByText(consent());
  await sendForm();
  expect(leads).not.toHaveBeenCalled();
  expect(screen.getByRole("alert").textContent).toBe(changed);
  screen.getByText(consent("Priya Silks"));
});

// ---- The cursor, the keyboard and the place on screen ----

test("a form that comes, and thanks that come late, leave the cursor in the question", async () => {
  let save = (_: Response) => {};
  leads.mockReturnValue(new Promise<Response>((done) => (save = done)));
  await open();
  await ask("Cars?");
  expect(document.activeElement).toBe(question());
  await sendForm();
  question().focus();
  type("Type your question", "And red");
  save(Response.json({ saved: true }));
  await settle();
  expect(thanks()).not.toBeNull();
  expect(document.activeElement).toBe(question());
  expect(question().value).toBe("And red");
});

test("late bad news doesn't take the cursor out of the question either", async () => {
  let refused = (_: Response) => {};
  leads.mockReturnValue(new Promise<Response>((done) => (refused = done)));
  await open();
  await ask("Cars?");
  await sendForm();
  question().focus();
  refused(
    refuse(400, "VALIDATION_FAILED", {
      phone: "Enter all digits. Outside India, start with + and your country code.",
    }),
  );
  await settle();
  screen.getByRole("alert");
  expect(document.activeElement).toBe(question());
});

test("while the visitor fills it in, a new answer neither moves the form nor the page", async () => {
  await open();
  await ask("Cars?");
  type("Type your question", "Cars?");
  await settle();
  fireEvent.keyDown(question(), { key: "Enter" });
  const phoneBox = box("Phone number");
  phoneBox.focus();
  const moved = vi.spyOn(Element.prototype, "scrollTop", "set");
  await settle();
  expect(order()).toEqual(["Cars?", "I'm not sure.", "FORM", "Cars?", "I'm not sure."]);
  expect(document.activeElement).toBe(phoneBox);
  expect(moved).not.toHaveBeenCalled();
});

test("each box brings up its own keyboard and what the phone knows", async () => {
  await open();
  await ask("Cars?");
  const boxes = within(form() as HTMLElement).getAllByRole<HTMLInputElement>("textbox");
  expect(boxes.map(({ type, autocomplete }) => [type, autocomplete])).toEqual([
    ["text", "name"],
    ["tel", "tel"],
    ["email", "email"],
  ]);
});

test("Enter goes to the next box and then to the button: only pressing that is a yes", async () => {
  await open();
  await ask("Cars?");
  type("Phone number", "9876543210");
  box("Name (optional)").focus();
  const enter = (more = {}) =>
    fireEvent.keyDown(document.activeElement as Element, { key: "Enter", ...more });
  enter({ isComposing: true }); // a Hindi or Tamil keyboard finishes a letter
  expect(document.activeElement).toBe(box("Name (optional)"));
  for (const name of ["Phone number", "Email"]) {
    expect(enter()).toBe(false); // the browser won't send the form
    expect(document.activeElement).toBe(box(name));
  }
  enter();
  const button = screen.getByRole("button", { name: "Send my details", description: consent() });
  expect(document.activeElement).toBe(button);
  expect(leads).not.toHaveBeenCalled();
});

/** jsdom draws nothing. The messages are 400 high, and this is what is where on the screen. */
function draw(tops: Record<string, [number, number]>) {
  const to: number[] = [];
  const proto = Element.prototype;
  vi.spyOn(proto, "scrollHeight", "get").mockReturnValue(2000);
  vi.spyOn(proto, "clientHeight", "get").mockReturnValue(400);
  vi.spyOn(proto, "scrollTop", "get").mockReturnValue(0);
  vi.spyOn(proto, "scrollTop", "set").mockImplementation((top) => void to.push(top));
  vi.spyOn(proto, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const [top, bottom] = tops[this.className] ?? [0, 0];
    return { top, bottom } as DOMRect;
  });
  return to;
}

test.each([
  ["short: it begins at the top, and the form is below it", 900, 840],
  ["longer than the screen: its end stays, and the form begins to show", 1500, 1220],
])("the form doesn't push the answer out of sight. The answer is %s", async (_, card, place) => {
  await open();
  const scrolled = draw({ visitor: [800, 840], card: [card, card + 450] });
  await ask("Cars?");
  expect(form()).not.toBeNull();
  expect(scrolled.at(-1)).toBe(place);
  await ask("Delivery?"); // now the form is above, and the newest answer is at the end
  expect(scrolled.at(-1)).toBe(2000);
});

test("the thanks can be seen, though the form was much higher", async () => {
  await open();
  await ask("Cars?");
  type("Phone number", "9876543210");
  const scrolled = draw({ log: [70, 470], card: [-130, -80] });
  press("Send my details");
  await settle();
  expect(scrolled).toEqual([-216]); // so far up from where it was
});

test("thanks that come late don't take the visitor away from a newer answer", async () => {
  let save = (_: Response) => {};
  leads.mockReturnValue(new Promise<Response>((done) => (save = done)));
  await open();
  await ask("Cars?");
  await sendForm();
  question().focus();
  await ask("Delivery?");
  const scrolled = draw({ log: [70, 470], card: [-130, -80] });
  save(Response.json({ saved: true }));
  await settle();
  expect(thanks()).not.toBeNull();
  expect(scrolled).toEqual([]);
});

test("a screen reader hears that the form came, not each of its boxes", async () => {
  await open();
  await ask("Cars?");
  expect(form()?.getAttribute("aria-live")).toBe("off");
  expect(screen.getByText(intro).closest("[aria-live]")).toBeNull();
});
