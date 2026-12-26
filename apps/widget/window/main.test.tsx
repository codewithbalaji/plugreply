import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/preact";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const key = `pk_${"a1".repeat(18)}`;
const site = "https://kaveri.example";
const chatId = "11111111-1111-4111-8111-111111111111";
const welcome = "Vanakkam! What are you looking for?";
const config = {
  publicKey: key,
  name: "Kaveri Help",
  storeName: "Priya's Sarees",
  look: { color: "#FFE600" },
  welcome,
  suggestedQuestions: ["How long is delivery?", "What are your prices?"],
  showPoweredBy: true,
};
const contact = { whatsapp: "https://wa.me/919876543210?text=Hi", email: "mailto:hi@a.example" };

type Body = Record<string, string>;
type Answer = (body: Body, headers: Record<string, string>) => Response | Promise<Response>;
const session = vi.fn<Answer>();
const messages = vi.fn<Answer>();
const human = vi.fn<(options: Record<string, (value?: string) => void>) => void>();
/** What happens when the window loads Cloudflare's script. */
const cloudflare = vi.fn<(script: HTMLScriptElement) => void>();
const told = vi.fn();
let listeners: [string, EventListener][] = [];
let online = true;
let darkPhone = false;
let phoneChanged = () => {};
/** The browser found out how big things are. jsdom draws nothing, so it never does. */
let watchers: (() => void)[] = [];
const sized = () => {
  for (const changed of watchers) changed();
};

const refuse = (status: number, code: string, message = "", retryAfter?: number) =>
  Response.json({ error: { code, message, retryAfter } }, { status });
const events = (...all: [string, unknown][]) =>
  new Response(
    all.map(([name, data]) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`).join(""),
  );
const meta: [string, unknown] = ["meta", { messageId: chatId, conversationId: chatId }];
const done: [string, unknown] = ["done", { counted: true }];
const answer = (text: string) => events(meta, ["delta", { text }], done);

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  online = true;
  localStorage.clear();
  session
    .mockReset()
    .mockImplementation(() =>
      Response.json({ token: "pass-1", expiresAt: "", conversationId: chatId, history: [] }),
    );
  messages.mockReset().mockImplementation(() => answer("In 3 days."));
  human.mockReset().mockImplementation(({ callback }) => callback?.("human-token"));
  told.mockReset();
  type Init = { body: string; headers: Record<string, string>; signal: AbortSignal };
  vi.stubGlobal("fetch", (path: string, init: Init) => {
    const door = { "/api/v1/session": session, "/api/v1/messages": messages }[path];
    return new Promise((answered, fail) => {
      init.signal.addEventListener("abort", () => fail(init.signal.reason));
      Promise.resolve(door?.(JSON.parse(init.body), init.headers)).then(answered, fail);
    });
  });
  darkPhone = false;
  watchers = [];
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() {
      return query.includes("dark") && darkPhone;
    },
    addEventListener: (_name: string, changed: () => void) => {
      phoneChanged = changed;
    },
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(changed: () => void) {
        watchers.push(changed);
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
  vi.spyOn(window, "postMessage").mockImplementation(told as never);
  delete window.turnstile;
  cloudflare.mockReset().mockImplementation((script) => {
    window.turnstile = {
      render: (_box, options) => {
        human(options as never);
        return "id";
      },
      remove: () => {},
    };
    script.onload?.(new Event("load"));
  });
  vi.spyOn(document.head, "append").mockImplementation(cloudflare as never);
  const add = window.addEventListener.bind(window);
  vi.spyOn(window, "addEventListener").mockImplementation((name: string, listener: unknown) => {
    listeners.push([name, listener as EventListener]);
    add(name, listener as EventListener);
  });
});
/** The window before this one is gone. */
function leave() {
  for (const [name, listener] of listeners) window.removeEventListener(name, listener);
  listeners = [];
}
afterEach(() => {
  leave();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

const say = (data: unknown, origin = site, source: Window | null = window) =>
  act(() => {
    window.dispatchEvent(new MessageEvent("message", { data, origin, source }));
  });
const init = (more = {}) => ({
  type: "pr:init",
  v: 1,
  pageUrl: `${site}/shipping`,
  open: true,
  config,
  ...more,
});
async function load(preview = "false", privacy = "https://app.example/privacy") {
  leave();
  document.body.innerHTML = `<div id="app" data-key="${key}" data-turnstile="site-key" data-privacy="${privacy}" data-preview="${preview}"></div>`;
  vi.resetModules();
  await import("./main");
}
async function open(message = init()) {
  await load();
  await say(message);
}
const box = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Type your question" });
const type = (value: string) => fireEvent.input(box(), { target: { value } });
async function ask(text: string) {
  type(text);
  await waitFor(() => expect(sendButton().disabled).toBe(false));
  fireEvent.keyDown(box(), { key: "Enter" });
}
const pass = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const sent = () => messages.mock.calls.map(([body]) => body);
const sendButton = () => screen.getByRole<HTMLButtonElement>("button", { name: "Send" });

test("says hello, then shows the welcome, the questions and our own lines", async () => {
  await load();
  expect(told).toHaveBeenCalledExactlyOnceWith({ type: "pr:hello", v: 1 }, "*");
  expect(document.body.textContent).toBe("");
  await say(init());
  // The page shows the window only after this.
  expect(told).toHaveBeenLastCalledWith({ type: "pr:ready", v: 1 }, site);
  screen.getByRole("heading", { name: "Kaveri Help" });
  screen.getByText(welcome);
  screen.getByText(/^AI answers\. Check important details with us\./);
  screen.getByText("Powered by BellReply");
  await waitFor(() => expect(document.activeElement).toBe(box()));
  expect(document.documentElement.style.getPropertyValue("--on-bot")).toBe("#000000");
});

test.each(["classic", "clean", "friendly", "bold"])(
  "%s has the link to our privacy page next to our line about the AI, in a new tab",
  async (design) => {
    await open(init({ config: { ...config, look: { ...config.look, design } } }));
    expect(document.documentElement.dataset.design).toBe(design);
    const link = screen.getByRole<HTMLAnchorElement>("link", { name: "Privacy" });
    expect(link.parentElement?.textContent).toBe(
      "AI answers. Check important details with us. Privacy",
    );
    expect(link.getAttribute("href")).toBe("https://app.example/privacy");
    expect(link.target).toBe("_blank");
    expect(link.rel).toMatch(/\bnoopener noreferrer\b/);
  },
);

test("the privacy link comes only from our own page, never from the website", async () => {
  await load("false", "");
  await say(
    init({
      privacy: "https://evil.example",
      config: { ...config, privacy: "https://evil.example" },
    }),
  );
  expect(screen.queryByRole("link", { name: "Privacy" })).toBeNull();
});

/** Those in the messages: our own one to the privacy page is always there. */
const chatLinks = () => within(screen.getByRole("log")).queryAllByRole("link");
const instant = () => screen.queryByText("Replies instantly");
const mark = () => document.querySelector("header [aria-hidden=true]")?.textContent;
const times = () =>
  [...document.querySelectorAll("time")].map((time) => time.textContent?.replace(/\s/g, " "));

test("the header has the first letters of the business, the name and our line", async () => {
  await open();
  expect(mark()).toBe("PS");
  expect(instant()).not.toBeNull();
  // The mark is only a picture: a screen reader reads the name.
  screen.getByRole("heading", { name: "Kaveri Help" });
  await open(init({ config: { ...config, storeName: undefined } }));
  expect(mark()).toBe("KH");
  await open(init({ config: { ...config, name: "!!!", storeName: "***" } }));
  expect(mark()).toBe("");
  expect(document.querySelector("header [aria-hidden=true] svg")).not.toBeNull();
});

test.each([
  ["light", true, "light", "light"],
  ["dark", false, "dark", "dark"],
  ["auto", true, "dark", "light"],
  [undefined, true, "dark", "light"], // a config from before, still kept at the edge
  ["black", false, "light", "dark"],
])("the owner chose %s, the phone is dark: %s", async (theme, dark, before, after) => {
  darkPhone = dark;
  await open(init({ config: { ...config, look: { ...config.look, theme } } }));
  expect(document.documentElement.dataset.theme).toBe(before);
  darkPhone = !dark; // while the chat is open
  phoneChanged();
  expect(document.documentElement.dataset.theme).toBe(after);
});

test("a config without a design, or with one we don't know, is Classic", async () => {
  await open(); // a button's code from before, or a config still kept at the edge
  expect(document.documentElement.dataset.design).toBe("classic");
  leave();
  const look = { ...config.look, design: 'bold"] * {}' };
  await open(init({ config: { ...config, look } }));
  expect(document.documentElement.dataset.design).toBe("classic");
});

test("all four designs are the same chat: the same parts in the same order, each said once", async () => {
  const seen = new Set<string>();
  for (const design of ["classic", "clean", "friendly", "bold"]) {
    localStorage.clear();
    await open(init({ config: { ...config, look: { ...config.look, design } } }));
    expect(document.documentElement.dataset.design).toBe(design);
    expect(screen.getAllByText(welcome)).toHaveLength(1);
    expect(screen.getByRole("log").firstElementChild?.textContent).toBe(welcome);
    vi.setSystemTime(new Date(2026, 11, 24, 10, 42));
    await ask("Delivery?");
    await screen.findByText("In 3 days.");
    await waitFor(() => expect(screen.getByRole("log").getAttribute("aria-busy")).toBe("false"));
    seen.add(document.body.innerHTML.replace(/datetime="[^"]*"/g, ""));
    leave();
  }
  expect(seen.size).toBe(1);
});

test("a time under the question and the answer, none under the welcome, and it isn't said aloud", async () => {
  await open();
  expect(times()).toEqual([]);
  vi.setSystemTime(new Date(2026, 11, 24, 10, 42));
  messages.mockResolvedValueOnce(refuse(429, "RATE_LIMITED"));
  await ask("Delivery?");
  await screen.findByText("You’re sending messages quickly. Please wait a moment.");
  expect(times()).toEqual(["10:42 am"]);
  vi.setSystemTime(new Date(2026, 11, 24, 10, 45));
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText("In 3 days.");
  expect(times()).toEqual(["10:42 am", "10:45 am"]);
  for (const time of document.querySelectorAll("time"))
    expect(time.getAttribute("aria-live")).toBe("off");
});

test("typing doesn't work out the old times again, but a new day gives them their date", async () => {
  await open();
  vi.setSystemTime(new Date(2026, 11, 24, 23, 58));
  await ask("Delivery?");
  await screen.findByText("In 3 days.");
  await waitFor(() => expect(screen.getByRole("log").getAttribute("aria-busy")).toBe("false"));
  const work = vi.spyOn(Date.prototype, "toLocaleString");
  for (const text of ["O", "On", "One"]) type(text);
  expect(work).not.toHaveBeenCalled();
  expect(times()).toEqual(["11:58 pm", "11:58 pm"]);
  vi.setSystemTime(new Date(2026, 11, 25, 0, 1));
  type("One m");
  expect(times()).toEqual(["24 Dec, 11:58 pm", "24 Dec, 11:58 pm"]);
  expect(work).toHaveBeenCalledTimes(2);
});

test.each([
  ["PS", 18, 24, 1],
  ["a wide ஹோ", 64, 24, 0.5],
  ["any, with the phone's text twice as big", 30, 64, 0.5],
])(
  "the round mark shows the whole letters: %s",
  async (_name, offsetWidth, offsetHeight, scale) => {
    await open();
    const letters = document.querySelector<HTMLElement>("header [aria-hidden=true] > span");
    if (!letters) throw new Error("There is no mark.");
    Object.defineProperties(letters, {
      offsetWidth: { value: offsetWidth },
      offsetHeight: { value: offsetHeight },
    });
    sized();
    expect(letters.style.transform).toBe(`scale(${scale})`);
  },
);

test("after a page change a message has its own time, or none when we don't know it", async () => {
  vi.setSystemTime(new Date(2026, 11, 24, 10, 42));
  const history = [
    { id: "1", role: "visitor", text: "One", createdAt: new Date(2026, 11, 23, 21, 5) },
    { id: "2", role: "bot", text: "Two", createdAt: new Date(2026, 11, 24, 9, 0) },
    { id: "3", role: "visitor", text: "Three" },
  ];
  session.mockImplementation(() =>
    Response.json({ token: "pass-1", expiresAt: "", conversationId: chatId, history }),
  );
  await open();
  await screen.findByText("Three");
  expect(times()).toEqual(["23 Dec, 9:05 pm", "9:00 am"]);
});

test("a tapped question starts one chat and shows the answer with its pages", async () => {
  const items = [
    { title: "Shipping policy", url: `${site}/shipping` },
    { title: "Prices.pdf", url: null },
    { title: "Bad", url: "javascript:alert(1)" },
  ];
  messages.mockResolvedValue(
    events(
      meta,
      ["delta", { text: "In **3** days. " }],
      ["delta", { text: "Free above ₹999." }],
      ["sources", { items }],
      done,
    ),
  );
  await open();
  fireEvent.click(screen.getByRole("button", { name: "How long is delivery?" }));
  const link = await screen.findByRole<HTMLAnchorElement>("link", { name: "Shipping policy" });
  expect(link.href).toBe(`${site}/shipping`);
  expect(link.rel).toBe("noopener noreferrer nofollow ugc");
  expect(chatLinks()).toHaveLength(1);
  screen.getByText("From: Prices.pdf");
  expect(screen.getByRole("log").textContent).toContain("In 3 days. Free above ₹999.");
  expect(screen.queryByRole("button", { name: "What are your prices?" })).toBeNull();

  expect(session).toHaveBeenCalledExactlyOnceWith(
    {
      publicKey: key,
      origin: site,
      pageUrl: `${site}/shipping`,
      visitorId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      turnstileToken: "human-token",
    },
    { "content-type": "application/json" },
  );
  expect(messages.mock.calls[0]).toEqual([
    { text: "How long is delivery?", clientMessageId: expect.stringMatching(/^[0-9a-f-]{36}$/) },
    { "content-type": "application/json", authorization: "Bearer pass-1" },
  ]);
});

test("the dots come after a moment, and go when the first sentence is there", async () => {
  let write: ReadableStreamDefaultController<Uint8Array> | undefined;
  messages.mockResolvedValue(
    new Response(
      new ReadableStream({
        start(controller) {
          write = controller;
        },
      }),
    ),
  );
  await open();
  await ask("Delivery?");
  expect(screen.queryByRole("img", { name: "Writing an answer" })).toBeNull();
  await pass(350);
  screen.getByRole("img", { name: "Writing an answer" });
  expect(screen.getByRole("log").getAttribute("aria-busy")).toBe("true");
  // One question at a time
  type("Another?");
  fireEvent.keyDown(box(), { key: "Enter" });
  expect(box().value).toBe("Another?");
  const encode = (text: string) => new TextEncoder().encode(text);
  write?.enqueue(encode('event: delta\ndata: {"text":"In 3 days."}\n\n'));
  await screen.findByText("In 3 days.");
  expect(screen.queryByRole("img", { name: "Writing an answer" })).toBeNull();
  write?.enqueue(encode('event: done\ndata: {"counted":true}\n\n'));
  await waitFor(() => expect(sendButton().disabled).toBe(false));
  expect(sent()).toHaveLength(1);
});

test("what the bot doesn't know comes with buttons that lead to the business", async () => {
  const text = "I'm not sure about that. You can ask us directly.";
  messages.mockResolvedValue(
    events(
      meta,
      ["fallback", { reason: "not_found", text, contact }],
      ["done", { counted: false }],
    ),
  );
  await open();
  await ask("Do you sell cars?");
  await screen.findByText(text);
  const href = (name: string) => screen.getByRole("link", { name }).getAttribute("href");
  expect([href("Chat on WhatsApp"), href("Send an email")]).toEqual([
    contact.whatsapp,
    contact.email,
  ]);
  expect(screen.queryByText("Please check this with us.")).toBeNull();
});

test.each([
  ["no buttons without a number or an email", { whatsapp: null, email: null }],
  ["no buttons to somewhere else", { whatsapp: "javascript:alert(1)", email: "https://a.example" }],
])("%s, and ready words when there are none", async (_name, links) => {
  messages.mockResolvedValue(
    events(meta, ["fallback", { reason: "limit_reached", text: "", contact: links }], done),
  );
  await open();
  await ask("Hello?");
  await screen.findByText("I can’t answer right now.");
  expect(chatLinks()).toEqual([]);
});

test("an answer that stops half way stays, and asks to check with the business", async () => {
  const fallback = { reason: "ai_unavailable", text: "Not shown", contact };
  messages.mockResolvedValue(
    events(meta, ["delta", { text: "In 3 days." }], ["fallback", fallback], done),
  );
  await open();
  await ask("Delivery?");
  await screen.findByText("Please check this with us.");
  screen.getByText("In 3 days.");
  screen.getByRole("link", { name: "Chat on WhatsApp" });
  expect(screen.queryByText("Not shown")).toBeNull();
});

test("Enter sends, but not with Shift, and not while a letter is being put together", async () => {
  await open();
  type("வணக்கம்");
  fireEvent.keyDown(box(), { key: "Enter", isComposing: true });
  fireEvent.keyDown(box(), { key: "Enter", keyCode: 229 }); // Safari
  fireEvent.keyDown(box(), { key: "Escape", isComposing: true });
  fireEvent.keyDown(box(), { key: "Escape", keyCode: 229 });
  expect(told).not.toHaveBeenCalledWith(expect.objectContaining({ type: "pr:resize" }), site);
  fireEvent.keyDown(box(), { key: "Enter", shiftKey: true });
  expect(box().value).toBe("வணக்கம்");
  fireEvent.keyDown(box(), { key: "Enter" });
  expect(box().value).toBe("");
  await waitFor(() => expect(sent()).toMatchObject([{ text: "வணக்கம்" }]));
});

test("the counter shows near the end, and a text that is too long can't be sent", async () => {
  await open();
  type("a".repeat(399));
  const seen = () => document.getElementById("count")?.textContent;
  const said = () => screen.getByRole("status").textContent;
  expect([seen(), said()]).toEqual(["", ""]);
  // A screen reader says it at a few steps, not at every key.
  const heard: (string | null)[] = [];
  for (let letters = 400; letters <= 503; letters++) {
    type(`  ${"a".repeat(letters)}  `);
    if (said() !== heard[heard.length - 1]) heard.push(said());
  }
  expect(heard).toEqual([
    "Letters left: 100",
    "Letters left: 50",
    "Letters left: 10",
    "Too long. Letters to remove: 1",
  ]);
  expect(seen()).toBe("Too long. Letters to remove: 3");
  type("a".repeat(480));
  expect(seen()).toBe("Letters left: 20");
  type("a".repeat(503));
  expect(sendButton().disabled).toBe(true);
  fireEvent.keyDown(box(), { key: "Enter" });
  expect(messages).not.toHaveBeenCalled();
  type("   ");
  expect(sendButton().disabled).toBe(true);
});

test("Escape and the button close the chat, and opening it again brings the cursor back", async () => {
  await open();
  fireEvent.keyDown(document.body, { key: "Escape" });
  fireEvent.click(screen.getByRole("button", { name: "Close chat" }));
  const closed = [{ type: "pr:resize", v: 1, state: "closed" }, site];
  expect(told.mock.calls.slice(2)).toEqual([closed, closed]);
  box().blur();
  await say(init());
  await waitFor(() => expect(document.activeElement).toBe(box()));
  expect(session).toHaveBeenCalledOnce();
});

test("an old pass is renewed, and the same question goes again once", async () => {
  messages.mockResolvedValueOnce(refuse(401, "SESSION_EXPIRED"));
  await open();
  await ask("Delivery?");
  await screen.findByText("In 3 days.");
  expect(session.mock.calls[1]?.[0]).toMatchObject({ conversationId: chatId });
  expect(human).toHaveBeenCalledTimes(2);
  expect(sent()[1]).toEqual(sent()[0]);

  messages.mockClear().mockImplementation(() => refuse(401, "SESSION_EXPIRED"));
  await ask("Again?");
  await screen.findByText("Something went wrong. Please try again.");
  expect(sent()).toHaveLength(2);
});

test("an answer that breaks off is asked for again with the same id, and shown once", async () => {
  messages.mockResolvedValueOnce(events(meta, ["delta", { text: "In 3" }]));
  await open();
  await ask("Delivery?");
  await screen.findByText("In 3");
  await pass(1000);
  await screen.findByText("In 3 days.");
  expect(screen.queryByText("In 3")).toBeNull();
  expect(sent()).toHaveLength(2);
  expect(sent()[1]).toEqual(sent()[0]);
});

test("when the server still writes the broken answer, we wait and don't blame the visitor", async () => {
  messages
    .mockResolvedValueOnce(events(meta))
    .mockResolvedValueOnce(refuse(429, "RATE_LIMITED", "", 7));
  await open();
  await ask("Delivery?");
  await pass(1100);
  await waitFor(() => expect(sent()).toHaveLength(2));
  expect(screen.queryByText(/sending messages quickly/)).toBeNull();
  await pass(7100);
  await screen.findByText("In 3 days.");
  expect(new Set(sent().map(({ clientMessageId }) => clientMessageId)).size).toBe(1);
});

test("after two breaks the visitor decides, with the same question", async () => {
  messages.mockImplementation(() => Promise.reject(new TypeError("Failed to fetch")));
  await open();
  await ask("Delivery?");
  await pass(1100);
  await screen.findByText("Something went wrong. Please try again.");
  expect(sent()).toHaveLength(2);
  messages.mockImplementation(() => answer("In 3 days."));
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText("In 3 days.");
  expect(sent()[2]).toEqual(sent()[0]);
  expect(screen.getAllByText("Delivery?")).toHaveLength(1);
});

const tooFast = "You’re sending messages quickly. Please wait a moment.";
const failed = "Something went wrong. Please try again.";
const dots = () => screen.queryByRole("img", { name: "Writing an answer" });

test("a server that never answers: we stop after 50 seconds, and ask once more", async () => {
  messages.mockImplementation(() => new Promise(() => {}));
  await open();
  await ask("Delivery?");
  await waitFor(() => expect(sent()).toHaveLength(1));
  await pass(49_000);
  expect(sent()).toHaveLength(1);
  await pass(2500);
  expect(sent()).toHaveLength(2);
  await pass(51_000);
  await screen.findByText(failed);
  expect(sent()).toHaveLength(2);
});

test("the dots come back while half an answer is asked for again", async () => {
  messages.mockResolvedValueOnce(events(meta, ["delta", { text: "In 3" }]));
  let give: (response: Response) => void = () => {};
  messages.mockImplementationOnce(
    () =>
      new Promise((done) => {
        give = done;
      }),
  );
  await open();
  await ask("Delivery?");
  await pass(1500);
  screen.getByText("In 3");
  expect(dots()).not.toBeNull();
  give(answer("In 3 days."));
  await screen.findByText("In 3 days.");
  expect(dots()).toBeNull();
});

test("waiting for a broken answer ends after a minute, never without a pause, and blames nobody", async () => {
  messages.mockResolvedValueOnce(events(meta));
  messages.mockImplementation(() => refuse(429, "RATE_LIMITED", "", 0));
  await open();
  await ask("Delivery?");
  await pass(1100);
  await pass(10_000);
  expect(sent().length).toBeGreaterThan(5);
  expect(sent().length).toBeLessThan(14);
  await pass(52_000);
  await screen.findByText(failed);
  expect(screen.queryByText(tooFast)).toBeNull();
  const { length } = sent();
  await pass(20_000);
  expect(sent()).toHaveLength(length);
});

test("really too fast is said at once, also soon after a broken answer", async () => {
  messages.mockResolvedValueOnce(events(meta));
  messages.mockImplementation(() => refuse(429, "RATE_LIMITED", "", 60));
  await open();
  await ask("Delivery?");
  await pass(1100);
  await screen.findByText(tooFast);
  await ask("Another?");
  await screen.findByText(tooFast);
  expect(sent()).toHaveLength(3);
});

test("after trouble at our server, Try again waits quietly for the first try to end", async () => {
  const busy = "Chat is busy, please try again in a minute.";
  messages
    .mockResolvedValueOnce(events(meta, ["error", { error: { code: "INTERNAL", message: busy } }]))
    .mockResolvedValueOnce(refuse(429, "RATE_LIMITED", "", 4))
    .mockResolvedValueOnce(refuse(429, "RATE_LIMITED", "", 4));
  await open();
  await ask("Delivery?");
  await screen.findByText(busy);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(sent()).toHaveLength(2));
  expect(screen.queryByText(tooFast)).toBeNull();
  await pass(4100);
  await pass(4100);
  await screen.findByText("In 3 days.");
  expect(sent()).toHaveLength(4);
  expect(new Set(sent().map(({ clientMessageId }) => clientMessageId)).size).toBe(1);
});

test("the start of the chat is refused: we don't blame the visitor, and Try again starts it", async () => {
  const busy = "The chat is busy. Please try again in a minute.";
  session.mockImplementationOnce(() => refuse(429, "RATE_LIMITED", "", 60));
  await open();
  await screen.findByText(busy);
  session.mockImplementationOnce(() => refuse(500, "INTERNAL", "Our server's words."));
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText("Our server's words.");
  expect(instant()).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(session).toHaveBeenCalledTimes(3));
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  expect(instant()).not.toBeNull();
  await ask("Delivery?");
  await screen.findByText("In 3 days.");
  expect(session).toHaveBeenCalledTimes(3);
});

test("too many new chats, and a question is waiting: busy, not too fast", async () => {
  session.mockImplementation(() => refuse(429, "RATE_LIMITED", "", 5));
  await open();
  await screen.findByText(/chat is busy/);
  await ask("Delivery?");
  await screen.findByText(/chat is busy/);
  expect(screen.queryByText(tooFast)).toBeNull();
  expect(messages).not.toHaveBeenCalled();
});

test("too fast, and trouble at our server, in plain words", async () => {
  messages.mockResolvedValueOnce(refuse(429, "RATE_LIMITED", "internal words"));
  await open();
  await ask("One");
  await screen.findByText("You’re sending messages quickly. Please wait a moment.");
  const busy = "Chat is busy, please try again in a minute.";
  messages.mockResolvedValueOnce(
    events(meta, ["error", { error: { code: "INTERNAL", message: busy } }]),
  );
  await ask("Two");
  await screen.findByText(busy);
  expect(screen.queryByText(/sending messages quickly/)).toBeNull();
  expect(sent()).toHaveLength(2);
});

test("a full chat gives way to a new one, with the question still there", async () => {
  messages.mockResolvedValueOnce(refuse(409, "CHAT_TOO_LONG"));
  await open();
  await ask("Number 31");
  await screen.findByText("This chat is full. Start a new chat to keep going.");
  expect(box().disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Start a new chat" }));
  expect(box().value).toBe("Number 31");
  screen.getByRole("button", { name: "How long is delivery?" });
  await waitFor(() => expect(session).toHaveBeenCalledTimes(2));
  expect(session.mock.calls[1]?.[0]).not.toHaveProperty("conversationId");
});

test("offline, the question waits and goes when the internet is back", async () => {
  await open();
  await waitFor(() => expect(session).toHaveBeenCalled());
  online = false;
  fireEvent(window, new Event("offline"));
  await screen.findByText("You’re offline. Please check your internet.");
  expect(instant()).toBeNull();
  await ask("Delivery?");
  await screen.findByText("You’re offline. We’ll send your message when you’re back.");
  expect(messages).not.toHaveBeenCalled();
  online = true;
  fireEvent(window, new Event("online"));
  await screen.findByText("In 3 days.");
  expect(screen.queryByText(/offline/)).toBeNull();
  expect(instant()).not.toBeNull();
});

test("the human check fails: we say so at once, and the next question tries again", async () => {
  human.mockImplementationOnce((options) => options["error-callback"]?.());
  await open();
  await screen.findByText("We couldn’t start the chat. Please try again.");
  expect(session).not.toHaveBeenCalled();
  await ask("Delivery?");
  await screen.findByText("In 3 days.");
});

const notStarted = "We couldn’t start the chat. Please try again.";

test.each([
  ["Cloudflare's script never comes", () => cloudflare.mockImplementationOnce(() => {}), 15],
  ["the check never answers", () => human.mockImplementationOnce(() => {}), 15],
  [
    "the visitor doesn't do what the check asks",
    () => human.mockImplementationOnce((options) => options["before-interactive-callback"]?.()),
    120,
  ],
])("%s: words and a way on, not dots for ever", async (_name, setUp, seconds) => {
  setUp();
  await open();
  await ask("Delivery?");
  await pass(seconds * 1000 - 1000);
  expect(screen.queryByText(notStarted)).toBeNull();
  await pass(1100);
  await screen.findByText(notStarted);
  expect(dots()).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText("In 3 days.");
  expect(sent()).toHaveLength(1);
});

test.each(["onload", "onerror"] as const)(
  "a blocker takes Cloudflare's script away: %s",
  async (how) => {
    cloudflare.mockImplementationOnce((script) => {
      queueMicrotask(() => (script[how] as (event: Event) => void)(new Event("x")));
    });
    await open();
    await screen.findByText(notStarted);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(session).toHaveBeenCalledOnce());
    expect(cloudflare).toHaveBeenCalledTimes(2);
  },
);

test("a bot that was switched off", async () => {
  session.mockImplementation(() => refuse(404, "BOT_NOT_FOUND"));
  await open();
  await screen.findByText("This chat isn’t available right now.");
});

const old = [
  { id: "1", role: "visitor", text: "<b>Old</b> question", createdAt: "" },
  { id: "2", role: "bot", text: "Old answer", createdAt: "" },
];
const resumed = () =>
  Response.json({ token: "pass-1", expiresAt: "", conversationId: chatId, history: old });

test("an old answer still has its buttons", async () => {
  const [question, reply] = old;
  const history = [question, { ...reply, contact }];
  session.mockImplementation(() =>
    Response.json({ token: "pass-1", expiresAt: "", conversationId: chatId, history }),
  );
  await open();
  await screen.findByRole("link", { name: "Chat on WhatsApp" });
});

test("a renewed pass doesn't show the old messages twice", async () => {
  session.mockImplementation(resumed);
  await open();
  await screen.findByText("Old answer");
  messages.mockResolvedValueOnce(refuse(401, "SESSION_EXPIRED"));
  await ask("Delivery?");
  await screen.findByText("In 3 days.");
  expect(session).toHaveBeenCalledTimes(2);
  expect(screen.getAllByText("Old answer")).toHaveLength(1);
});

test("a try-out and a real chat in the same browser know nothing of each other", async () => {
  await open();
  await waitFor(() => expect(localStorage.length).toBe(1));
  await load("true");
  await say(init({ accessToken: "owner" }));
  await waitFor(() => expect(localStorage.length).toBe(2));
  const [real, tryOut] = session.mock.calls.map(([body]) => body);
  expect(tryOut).not.toHaveProperty("conversationId");
  expect(tryOut?.visitorId).not.toBe(real?.visitorId);
});

test("the page can ask if the window lives", async () => {
  const ping = { type: "pr:ping", v: 1 };
  await load();
  await say(ping);
  expect(told).toHaveBeenCalledOnce(); // only hello: nothing is drawn yet
  await say(init());
  told.mockClear();
  await say(ping, "https://evil.example");
  expect(told).not.toHaveBeenCalled();
  await say(ping);
  expect(told).toHaveBeenCalledExactlyOnceWith({ type: "pr:ready", v: 1 }, site);
});

test("the phone's Back button closes the chat, once for each time it is open", async () => {
  const watchers: { onclose?: () => void; destroy: () => void }[] = [];
  vi.stubGlobal(
    "CloseWatcher",
    class {
      destroy = vi.fn();
      constructor() {
        watchers.push(this);
      }
    },
  );
  await open();
  await say(init());
  expect(watchers).toHaveLength(1);
  watchers[0]?.onclose?.();
  expect(told).toHaveBeenLastCalledWith({ type: "pr:resize", v: 1, state: "closed" }, site);
  await say(init());
  expect(watchers).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Close chat" }));
  expect(watchers[1]?.destroy).toHaveBeenCalled();

  await load("true");
  await say(init());
  expect(watchers).toHaveLength(2);
});

test("the same chat goes on for 24 hours, not longer", async () => {
  await open();
  await waitFor(() => expect(localStorage.length).toBe(1));
  const { visitorId } = session.mock.calls[0]?.[0] ?? {};

  session.mockImplementation(resumed);
  await open();
  await screen.findByText("Old answer");
  screen.getByText("<b>Old</b> question");
  expect(session.mock.calls[1]?.[0]).toMatchObject({ visitorId, conversationId: chatId });

  vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000 + 1);
  await open();
  await waitFor(() => expect(session).toHaveBeenCalledTimes(3));
  expect(session.mock.calls[2]?.[0]).toMatchObject({ visitorId });
  expect(session.mock.calls[2]?.[0]).not.toHaveProperty("conversationId");
});

test("a browser that remembers nothing can still chat", async () => {
  const blocked = () => {
    throw new DOMException("Blocked", "SecurityError");
  };
  vi.spyOn(window, "localStorage", "get").mockImplementation(blocked);
  await open();
  await ask("Delivery?");
  await screen.findByText("In 3 days.");
  messages.mockResolvedValueOnce(refuse(401, "SESSION_EXPIRED"));
  await ask("Again?");
  await waitFor(() => expect(session).toHaveBeenCalledTimes(2));
  expect(session.mock.calls[1]?.[0]).toMatchObject({
    visitorId: session.mock.calls[0]?.[0].visitorId,
    conversationId: chatId,
  });
});

test("only the page around the window is heard, and never another one later", async () => {
  await load();
  const other = document.body.appendChild(document.createElement("iframe")).contentWindow;
  await say(init(), site, other);
  await say(init(), "null");
  await say(init({ v: 2 }));
  await say(null);
  expect(screen.queryByRole("textbox")).toBeNull();
  await say(init());
  await say(init({ config: { ...config, name: "Evil" } }), "https://evil.example");
  screen.getByRole("heading", { name: "Kaveri Help" });
});

test("a config with bad values can't do harm", async () => {
  await open(
    init({
      pageUrl: "https://evil.example/",
      config: {
        storeName: { evil: "<b>x</b>" },
        name: `<img src=x onerror=alert(1)>${"n".repeat(100)}`,
        look: {
          color: "red;background:url(https://evil.example)",
          logoUrl: "https://evil.example",
        },
        welcome: `<script>alert(1)</script>${"w".repeat(900)}`,
        suggestedQuestions: [{}, "", "q".repeat(99), "four"],
        turnstileSiteKey: "evil",
        showPoweredBy: "no",
      },
    }),
  );
  expect(document.querySelectorAll("img, script")).toHaveLength(0);
  expect(screen.getByRole("heading").textContent).toHaveLength(40);
  expect(screen.getByText(/^<script>/).textContent).toHaveLength(200);
  expect(screen.getAllByRole("button", { name: /^q+$/ })[0]?.textContent).toHaveLength(60);
  expect(screen.queryByText("four")).toBeNull();
  expect(document.documentElement.style.getPropertyValue("--bot")).toBe("#0F766E");
  screen.getByText("Powered by BellReply");
  await waitFor(() => expect(session).toHaveBeenCalled());
  expect(session.mock.calls[0]?.[0].pageUrl).toBe(`${site}/`);
  expect(human.mock.calls[0]?.[0].sitekey).toBe("site-key");
});

test("no config at all: the ready-made look", async () => {
  await open(init({ config: undefined }));
  screen.getByRole("heading", { name: "Chat" });
  screen.getByText("Hi! How can I help you?");
});

test("a try-out uses the owner's sign-in in place of the human check, and has nothing to close", async () => {
  await load("true");
  await say(init({ accessToken: "owner-1" }));
  await waitFor(() => expect(session).toHaveBeenCalled());
  const [body, headers] = session.mock.calls[0] ?? [];
  expect(body).toMatchObject({ preview: true });
  expect(body).not.toHaveProperty("turnstileToken");
  expect(headers?.authorization).toBe("Bearer owner-1");
  expect(human).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Close chat" })).toBeNull();

  // The dashboard sends a fresh sign-in before the old one ends.
  await say(init({ accessToken: "owner-2" }));
  messages.mockResolvedValueOnce(refuse(401, "SESSION_EXPIRED"));
  await ask("Delivery?");
  await screen.findByText("In 3 days.");
  expect(session.mock.calls[1]?.[1].authorization).toBe("Bearer owner-2");
});

/** Our dashboard, as the page that our server made names it. */
const dashboard = "https://app.example";
const tellAsk = (more = {}, from = dashboard, source: Window | null = window) =>
  say(
    { type: "pr:ask", v: 1, text: "Do you give a guarantee?", fresh: false, ...more },
    from,
    source,
  );
const chatNews = () => told.mock.calls.filter(([{ type }]) => type === "pr:chat");
async function tryOut(from = dashboard) {
  await load("true");
  await say(init({ open: false, accessToken: "owner" }), from);
  await waitFor(() => expect(session).toHaveBeenCalled());
}

test("in the owner's try-out our dashboard asks a question, and hears when its answer is there", async () => {
  await tryOut();
  expect(chatNews()).toEqual([[{ type: "pr:chat", v: 1, busy: false, question: null }, dashboard]]);
  await tellAsk({ text: "  Do you give a guarantee?\n" });
  await screen.findByText("In 3 days.");
  expect(messages.mock.calls.map(([{ text }]) => text)).toEqual(["Do you give a guarantee?"]);
  await waitFor(() => expect(chatNews()).toHaveLength(3));
  expect(chatNews().map(([{ busy, question }]) => [busy, question])).toEqual([
    [false, null],
    [true, null],
    [false, "Do you give a guarantee?"],
  ]);
  expect(chatNews().every(([, to]) => to === dashboard)).toBe(true);

  // Also what the owner typed in the chat itself.
  await ask("Delivery?");
  await waitFor(() => expect(chatNews().at(-1)?.[0].question).toBe("Delivery?"));
});

test("on a real website nobody can make the visitor ask something, not even our dashboard's address", async () => {
  for (const from of [site, dashboard]) {
    await load("false");
    await say(init(), from);
    await tellAsk({}, from);
    await tellAsk({ fresh: true }, from);
  }
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
  });
  expect(messages).not.toHaveBeenCalled();
  expect(document.querySelector(".visitor")).toBeNull();
  expect(chatNews()).toEqual([]);
});

test.each([
  site,
  "http://app.example",
  "https://app.example:8443",
  "https://app.example.evil.example",
  "https://www.app.example",
])("a try-out inside %s takes no question and tells nothing", async (from) => {
  await tryOut(from);
  await tellAsk({}, from);
  await tellAsk({}, dashboard); // it hears only the page it began with
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
  });
  expect(messages).not.toHaveBeenCalled();
  expect(chatNews()).toEqual([]);
});

test("another frame, a wrong question and a second tap ask nothing", async () => {
  await load("true");
  await tellAsk(); // before the chat is there
  await say(init({ open: false, accessToken: "owner" }), dashboard);
  const other = document.body.appendChild(document.createElement("iframe")).contentWindow;
  await tellAsk({}, dashboard, other);
  for (const text of [undefined, 7, { evil: 1 }, "  ", "a".repeat(501)]) await tellAsk({ text });
  await tellAsk({ v: 2 });
  expect(messages).not.toHaveBeenCalled();
  await tellAsk({ text: "<b>First</b>" });
  await tellAsk({ text: "Second" });
  await tellAsk({ text: "Third", fresh: true });
  await screen.findByText("In 3 days.");
  expect(document.querySelector(".visitor")?.textContent).toBe("<b>First</b>");
  expect(messages).toHaveBeenCalledOnce();
});

test("asked again it is a new chat, so the old answer can't colour the new one", async () => {
  await tryOut();
  await tellAsk();
  await screen.findByText("In 3 days.");
  await waitFor(() => expect(chatNews().at(-1)?.[0].busy).toBe(false));
  messages.mockImplementation(() => answer("One year."));
  await tellAsk({ fresh: true });
  await screen.findByText("One year.");
  expect(screen.queryByText("In 3 days.")).toBeNull();
  expect(session).toHaveBeenCalledTimes(2);
  expect(session.mock.calls[1]?.[0].conversationId).toBeUndefined();
});

test("a full try-out begins a new chat for the next question", async () => {
  await tryOut();
  messages.mockResolvedValueOnce(refuse(409, "CHAT_TOO_LONG"));
  await tellAsk({ text: "One too many" });
  await screen.findByRole("button", { name: "Start a new chat" });
  expect(chatNews().at(-1)?.[0]).toMatchObject({ busy: false, question: null });
  await tellAsk();
  await screen.findByText("In 3 days.");
  expect(session).toHaveBeenCalledTimes(2);
  expect(screen.queryByText("One too many")).toBeNull();
});

const changed = {
  ...config,
  name: "Kaveri Friend",
  look: { color: "#BE185D", theme: "dark", design: "bold" },
  welcome: "Namaste!",
  suggestedQuestions: ["Do you ship to Pune?"],
};
const looks = () => ({
  name: screen.getByRole("heading").textContent,
  color: document.documentElement.style.getPropertyValue("--bot"),
  theme: document.documentElement.dataset.theme,
  design: document.documentElement.dataset.design,
});
const before = { name: "Kaveri Help", color: "#FFE600", theme: "light", design: "classic" };

test("a try-out shows a look that isn't saved yet, and the chat, the cursor and the pass stay", async () => {
  await load("true");
  await say(init({ open: false, accessToken: "owner" }));
  expect(looks()).toEqual(before);
  await ask("Delivery?");
  await screen.findByText("In 3 days.");
  type("half a quest");
  const elsewhere = document.body.appendChild(document.createElement("button"));
  elsewhere.focus();
  screen.getByRole("log").scrollTop = 7;
  const scroll = vi.spyOn(screen.getByRole("log"), "scrollTop", "set");
  await say(init({ open: false, accessToken: "owner", config: changed }));
  expect(looks()).toEqual({
    name: "Kaveri Friend",
    color: "#BE185D",
    theme: "dark",
    design: "bold",
  });
  screen.getByText("Namaste!");
  screen.getByText("In 3 days.");
  expect(box().value).toBe("half a quest");
  expect(document.activeElement).toBe(elsewhere);
  expect(scroll).not.toHaveBeenCalled();
  expect(session).toHaveBeenCalledOnce();
});

const logo = `/logo/${chatId}/${chatId}.png`;
const logo2 = logo.replace("1.png", "2.png");
const withLogo = (logoUrl: unknown, design = "classic") => ({
  ...config,
  look: { color: "#FFE600", design, logoUrl },
});
const round = () => document.querySelector(".mark") as HTMLElement;
const picture = () => document.querySelector("img") as HTMLImageElement;

test.each(["classic", "clean", "friendly", "bold"])(
  "%s: the letters stand there until the logo is loaded, and a screen reader hears neither",
  async (design) => {
    await open(init({ config: withLogo(logo, design) }));
    expect(round().className).toBe("mark");
    expect(round().textContent).toBe("PS");
    expect(round().getAttribute("aria-hidden")).toBe("true");
    expect(picture().getAttribute("src")).toBe(logo);
    expect(picture().alt).toBe("");
    fireEvent.load(picture());
    await waitFor(() => expect(round().className).toBe("mark logo"));
  },
);

test("a logo that can't load leaves the letters, and nothing broken", async () => {
  await open(init({ config: withLogo(logo) }));
  fireEvent.error(picture());
  expect(round().className).toBe("mark");
  expect(round().textContent).toBe("PS");
});

test("in a try-out a new logo takes the place of the old one, and without one the letters are back", async () => {
  await load("true");
  await say(init({ config: withLogo(logo) }));
  fireEvent.load(picture());
  await waitFor(() => expect(round().className).toBe("mark logo"));

  await say(init({ config: withLogo(logo2) }));
  expect(document.querySelectorAll("img")).toHaveLength(1);
  expect(picture().getAttribute("src")).toBe(logo2);
  expect(round().className).toBe("mark"); // the new one isn't there yet
  fireEvent.load(picture());
  await waitFor(() => expect(round().className).toBe("mark logo"));

  await say(init({ config: withLogo(null) }));
  expect(picture()).toBeNull();
  expect(round().className).toBe("mark");
  expect(round().textContent).toBe("PS");
});

test.each([
  `https://evil.example${logo}`,
  `//evil.example${logo}`,
  `${logo}?x`,
  logo.replace("png", "svg"),
  "/logo/../api/v1/health",
  "javascript:alert(1)",
  "data:image/png;base64,AAAA",
  [logo],
  { toString: () => logo },
])("%j from the page is no logo", async (hostile) => {
  await open(init({ config: withLogo(hostile) }));
  expect(picture()).toBeNull();
  expect(round().textContent).toBe("PS");
});

test("each value of a look that isn't saved yet is checked too", async () => {
  await load("true");
  await say(init({ open: false }));
  const look = { color: "red;background:url(https://evil.example)", theme: "<b>", design: 4 };
  const name = `<img src=x onerror=alert(1)>${"😀".repeat(40)}`;
  await say(init({ open: false, config: { ...changed, look, name, suggestedQuestions: "x" } }));
  expect(looks()).toEqual({
    name: `<img src=x onerror=alert(1)>${"😀".repeat(12)}`, // 40 letters, no half emoji
    color: "#0F766E",
    theme: "light",
    design: "classic",
  });
  expect(document.querySelector("img")).toBeNull();
});

test("in a try-out, another page or another frame can't change the look", async () => {
  await load("true");
  const other = document.body.appendChild(document.createElement("iframe")).contentWindow;
  await say(init({ open: false }), site, other); // the right address, but not the page around us
  expect(screen.queryByRole("heading")).toBeNull();
  await say(init({ open: false }));
  await say(init({ open: false, config: changed }), "https://evil.example");
  await say(init({ open: false, config: changed }), `${site}.evil.example`);
  await say(init({ open: false, config: changed }), site, other);
  expect(looks()).toEqual(before);
});

/** Where the log was scrolled to. jsdom draws nothing, so every log is 900 high here. */
function watchScroll() {
  const to: number[] = [];
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(900);
  vi.spyOn(Element.prototype, "scrollTop", "set").mockImplementation((top) => void to.push(top));
  return to;
}

test("a new chat stays at the start of the welcome, until there is something new at the end", async () => {
  const scrolled = watchScroll();
  await open();
  await waitFor(() => expect(session).toHaveBeenCalled());
  await pass(100); // the pass is there, with no earlier messages
  expect(scrolled).toEqual([]);
  messages.mockImplementation(() => new Promise(() => {}));
  await ask("Delivery?");
  await pass(350);
  screen.getByRole("img", { name: "Writing an answer" });
  expect(new Set(scrolled)).toEqual(new Set([900]));
});

test("a new chat after a full one begins at its start again", async () => {
  const scrolled = watchScroll();
  messages.mockResolvedValueOnce(refuse(409, "CHAT_TOO_LONG"));
  await open();
  await ask("Number 31");
  await screen.findByText("This chat is full. Start a new chat to keep going.");
  expect(scrolled.at(-1)).toBe(900);
  fireEvent.click(screen.getByRole("button", { name: "Start a new chat" }));
  await waitFor(() => expect(session).toHaveBeenCalledTimes(2));
  await pass(100);
  expect(scrolled.at(-1)).toBe(0);
});

test("a visitor who comes back sees the last message", async () => {
  const scrolled = watchScroll();
  session.mockImplementation(resumed);
  await open();
  await screen.findByText("Old answer");
  expect(scrolled.at(-1)).toBe(900);
});

test("whoever reads further up stays there, but their own question always shows", async () => {
  const scrolled = watchScroll();
  await open();
  sized();
  expect(scrolled).toEqual([]); // only the welcome: its start matters
  await ask("Delivery?");
  await screen.findByText("In 3 days.");
  await waitFor(() => expect(screen.getByRole("log").getAttribute("aria-busy")).toBe("false"));
  scrolled.length = 0;
  sized(); // the keyboard came up
  expect(scrolled).toEqual([900]);

  // jsdom says 0 for where the log is and how high it shows: 900 from its end.
  fireEvent.scroll(screen.getByRole("log"));
  scrolled.length = 0;
  sized();
  online = false;
  act(() => void window.dispatchEvent(new Event("offline")));
  expect(scrolled).toEqual([]);
  online = true;
  act(() => void window.dispatchEvent(new Event("online")));
  await ask("Prices?");
  await waitFor(() => expect(scrolled).toContain(900));
});

test("the text box grows by itself where the browser can't do it", async () => {
  for (const [can, height] of [
    [false, "900px"],
    [true, ""],
  ] as const) {
    vi.stubGlobal("CSS", { supports: () => can });
    watchScroll();
    await open();
    type("One\nTwo");
    await waitFor(() => expect(box().style.height).toBe(height));
  }
});

test("each text says its own direction, and Hindi and Tamil their language", async () => {
  messages.mockImplementation(() => answer("3 நாட்களில்."));
  await open();
  await ask("डिलीवरी?");
  const said = [await screen.findByText("डिलीवरी?"), await screen.findByText("3 நாட்களில்.")];
  const bubbles = said.map((text) => text.closest("[dir=auto]")?.getAttribute("lang"));
  expect(bubbles).toEqual(["hi", "ta"]);
  expect(screen.getByText(welcome).getAttribute("lang")).toBeNull();
  expect(box().dir).toBe("auto");
});

test("a problem before the first question scrolls into view, and so does being offline", async () => {
  const scrolled = watchScroll();
  session.mockResolvedValue(refuse(404, "BOT_NOT_FOUND"));
  await open();
  await screen.findByText("This chat isn’t available right now.");
  expect(scrolled).toEqual([900]);

  scrolled.length = 0;
  session.mockResolvedValue(
    Response.json({ token: "pass-1", expiresAt: "", conversationId: chatId, history: [] }),
  );
  await open();
  expect(scrolled).toEqual([]);
  online = false;
  act(() => void window.dispatchEvent(new Event("offline")));
  expect(scrolled).toEqual([900]);
});

test("only in a try-out the page behind scrolls on, so an owner reaches the form below the preview", () => {
  const css = readFileSync(`${import.meta.dirname}/window.css`, "utf8");
  const rules = [...css.matchAll(/^(.*) \{[^}]*overscroll-behavior: (\w+);/gm)];
  expect(rules.map(([, who, how]) => [who, how])).toEqual([
    [".log", "contain"],
    ['[data-preview="true"] .log', "auto"],
  ]);
});

test("a real chat keeps the look it began with, whatever the page sends later", async () => {
  await open();
  await say(init({ config: changed, fresh: true }));
  expect(looks()).toEqual(before);
  screen.getByText(welcome);
  expect(screen.queryByText("Namaste!")).toBeNull();
});

test("the preview begins with the welcome, and leaves the owner's other try-out alone", async () => {
  session.mockImplementation(resumed);
  await load("true");
  await say(init({ open: false, accessToken: "owner" }));
  await screen.findByText("Old answer");
  const remembered = JSON.stringify(localStorage);
  session.mockImplementation(() =>
    Response.json({ token: "pass-2", expiresAt: "", conversationId: key, history: [] }),
  );
  await load("true");
  await say(init({ open: false, accessToken: "owner", fresh: true }));
  await waitFor(() => expect(session).toHaveBeenCalledTimes(2));
  await ask("Delivery?");
  await screen.findByText("In 3 days.");
  expect(session.mock.calls[1]?.[0]).not.toHaveProperty("conversationId");
  expect(screen.queryByText("Old answer")).toBeNull();
  expect(JSON.stringify(localStorage)).toBe(remembered);
});

test("a real chat goes on for the visitor, also when the page asks for a fresh one", async () => {
  await open();
  await waitFor(() => expect(localStorage.length).toBe(1));
  session.mockImplementation(resumed);
  await open(init({ fresh: true }));
  await screen.findByText("Old answer");
});

test("on a website, a sign-in from the page is ignored", async () => {
  await open(init({ accessToken: "stolen" }));
  await waitFor(() => expect(session).toHaveBeenCalled());
  const [body, headers] = session.mock.calls[0] ?? [];
  expect(body).not.toHaveProperty("preview");
  expect(headers).not.toHaveProperty("authorization");
});

test("nothing for axe to complain about: welcome, an answer and a problem", async () => {
  // axe-core comes with the browser tests' @axe-core/playwright.
  const near = createRequire(createRequire(import.meta.url).resolve("@axe-core/playwright"));
  type Axe = {
    run(
      page: Document,
      options: object,
    ): Promise<{ violations: { id: string; nodes: { html: string }[] }[] }>;
  };
  const axe: Axe = near("axe-core");
  document.documentElement.lang = "en";
  document.title = "Chat";
  const check = async () => {
    // jsdom draws nothing, so colours can't be checked here.
    const rules = { "color-contrast": { enabled: false } };
    const { violations } = await axe.run(document, { rules });
    expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);
  };
  await open();
  await check();
  messages.mockResolvedValueOnce(
    events(meta, ["fallback", { reason: "not_found", text: "- One\n- Two", contact }], done),
  );
  await ask("Delivery?");
  await screen.findByRole("link", { name: "Chat on WhatsApp" });
  messages.mockResolvedValueOnce(refuse(429, "RATE_LIMITED"));
  await ask("Again?");
  await screen.findByRole("button", { name: "Try again" });
  await check();
});
