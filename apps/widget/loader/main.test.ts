import { afterEach, beforeEach, expect, test, vi } from "vitest";

const chat = "https://chat.example";
const key = `pk_${"a1".repeat(18)}`;
const config = {
  name: "Kaveri Help",
  look: { color: "#FFE600", position: "right", logoUrl: null, buttonText: null as string | null },
};

let root: ShadowRoot | undefined;
let phone = false;
let rotated: () => void;
const listeners: Parameters<typeof window.removeEventListener>[] = [];
const observers: MutationObserver[] = [];
const get = vi.fn<(url: string) => Promise<Response>>();
const warn = vi.fn();
const scrollTo = vi.fn();

beforeEach(() => {
  root = undefined;
  phone = false;
  vi.useFakeTimers();
  get.mockReset().mockImplementation(async () => Response.json(config));
  vi.stubGlobal("fetch", get);
  vi.stubGlobal("matchMedia", () => ({
    get matches() {
      return phone;
    },
    addEventListener: (_name: string, changed: () => void) => {
      rotated = changed;
    },
  }));
  vi.stubGlobal("scrollTo", scrollTo);
  vi.stubGlobal("VERSION", "test");
  const Observer = MutationObserver;
  vi.stubGlobal(
    "MutationObserver",
    class extends Observer {
      constructor(changed: MutationCallback) {
        super(changed);
        observers.push(this);
      }
    },
  );
  vi.spyOn(console, "warn").mockImplementation(warn);
  const attach = Element.prototype.attachShadow;
  vi.spyOn(Element.prototype, "attachShadow").mockImplementation(function (this: Element, init) {
    expect(init.mode).toBe("closed");
    root = attach.call(this, init);
    return root;
  });
  const add = window.addEventListener.bind(window);
  vi.spyOn(window, "addEventListener").mockImplementation((...args: unknown[]) => {
    listeners.push(args as (typeof listeners)[0]);
    add(...(args as Parameters<typeof add>));
  });
});

/** The visitor leaves the page. */
function leave() {
  for (const observer of observers.splice(0)) observer.disconnect();
  for (const args of listeners.splice(0)) window.removeEventListener(...args);
  for (const host of hosts()) host.remove();
  document.head.innerHTML = document.body.innerHTML = "";
  delete window.BellReply;
}

afterEach(() => {
  leave();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  document.documentElement.removeAttribute("style");
  document.body.inert = false;
  sessionStorage.clear();
});

const hosts = () => [...document.querySelectorAll("bellreply-chat")];
const button = () => root?.querySelector("button") as HTMLButtonElement;
const panel = () => root?.querySelector("div") as HTMLDivElement;
const frame = () => root?.querySelector("iframe") as HTMLIFrameElement;

async function load(attributes = "", bot = key) {
  document.body.innerHTML += `<script src="${chat}/v1/loader.js" data-bot="${bot}" ${attributes}></script>`;
  vi.resetModules();
  await import("./main");
  await vi.advanceTimersByTimeAsync(0);
}
function say(data: unknown, origin = chat, source: Window | null = frame().contentWindow) {
  window.dispatchEvent(new MessageEvent("message", { data, origin, source }));
}
const hello = { type: "pr:hello", v: 1 };
const ready = { type: "pr:ready", v: 1 };
const note = () => root?.querySelector("p")?.textContent;
const isOpen = () => panel().classList.contains("open");
/** The visitor taps, and the window comes up. */
function open() {
  button().click();
  say(hello);
  say(ready);
}
const closed = { type: "pr:resize", v: 1, state: "closed" };

test("one button, with a label and colours that can be read, and nothing else until the first tap", async () => {
  await load();
  expect(get).toHaveBeenCalledExactlyOnceWith(`${chat}/api/v1/config/${key}`, expect.anything());
  expect(button().getAttribute("aria-label")).toBe("Open chat");
  expect(hosts()[0]?.getAttribute("style")).toContain("--back: #FFE600; --text: #000000");
  expect(button().querySelector("span")).toBeNull(); // only the icon, in the middle
  expect(frame()).toBeNull();
  expect(window.BellReply).toEqual({ version: "test" });
});

test("the button's own words are part of its label", async () => {
  const look = { ...config.look, buttonText: "<b>Need help?</b>" };
  get.mockImplementation(async () => Response.json({ ...config, look }));
  await load();
  expect(button().getAttribute("aria-label")).toBe("Open chat: <b>Need help?</b>");
  expect(button().querySelector("b")).toBeNull();
  expect(button().querySelector("span")?.textContent).toBe("<b>Need help?</b>");
});

test("20 letters fit on the button, and an emoji is one of them", async () => {
  const look = { ...config.look, buttonText: "😀".repeat(21) };
  get.mockImplementation(async () => Response.json({ ...config, look }));
  await load();
  expect(button().querySelector("span")?.textContent).toBe("😀".repeat(20));
});

test.each([
  ["dark", "dark"],
  ["light", "light"],
  ["auto", "auto"],
  [undefined, "auto"], // a config from before, still kept at the edge
  ["black", "auto"],
])("the owner's choice %s makes the button %s", async (theme, seen) => {
  get.mockImplementation(async () => Response.json({ ...config, look: { ...config.look, theme } }));
  await load();
  expect((hosts()[0] as HTMLElement).dataset.chatTheme).toBe(seen);
});

test.each([
  ["classic", "classic"],
  ["clean", "clean"],
  ["friendly", "friendly"],
  ["bold", "bold"],
  [undefined, "classic"], // a config from before, still kept at the edge
  ["Bold", "classic"],
  ["bold]){}*{display:none", "classic"],
])("the owner's design %s makes the button %s", async (design, seen) => {
  get.mockImplementation(async () =>
    Response.json({ ...config, look: { ...config.look, design } }),
  );
  await load();
  expect((hosts()[0] as HTMLElement).dataset.chatDesign).toBe(seen);
});

test("loaded twice, there is one button", async () => {
  await load();
  await load();
  expect(hosts()).toHaveLength(1);
  expect(get).toHaveBeenCalledOnce();
});

test.each([
  ["our server is down", () => get.mockRejectedValue(new TypeError("Failed to fetch"))],
  ["the website isn't in the list", () => get.mockResolvedValue(new Response("", { status: 403 }))],
  ["the answer is nonsense", () => get.mockResolvedValue(Response.json({}))],
])("no button and one warning when %s", async (_name, setUp) => {
  setUp();
  await load();
  await vi.advanceTimersByTimeAsync(3000);
  expect(hosts()).toEqual([]);
  expect(warn).toHaveBeenCalledOnce();
});

test.each([
  ["no answer", () => get.mockRejectedValueOnce(new TypeError("Failed to fetch"))],
  ["a 503", () => get.mockResolvedValueOnce(new Response("", { status: 503 }))],
])("after %s it asks once more, 3 seconds later", async (_name, setUp) => {
  setUp();
  await load();
  expect(hosts()).toEqual([]);
  await vi.advanceTimersByTimeAsync(3000);
  expect(hosts()).toHaveLength(1);
  expect(get).toHaveBeenCalledTimes(2);
  expect(warn).not.toHaveBeenCalled();
});

test.each([
  [403, 1, "This website isn't in the owner's list, or the bot is off."],
  [404, 1, "This website isn't in the owner's list, or the bot is off."],
  [429, 1, "BellReply is busy, or this website isn't in the owner's list, or the bot is off."],
  [500, 2, "BellReply is busy, or this website isn't in the owner's list, or the bot is off."],
])("a %i is asked for %i time(s), and the console says why", async (status, times, why) => {
  get.mockImplementation(async () => new Response("", { status }));
  await load();
  await vi.advanceTimersByTimeAsync(10_000);
  expect(get).toHaveBeenCalledTimes(times);
  expect(warn.mock.calls.map(([, error]) => error.message)).toEqual([why]);
});

test("a wrong key asks nothing", async () => {
  await load("", "pk_../../evil");
  expect([hosts().length, get.mock.calls.length, warn.mock.calls.length]).toEqual([0, 0, 1]);
});

test("a line from another address of ours gets its look and its window from there, and hears only it", async () => {
  const other = "https://chat.new.example";
  document.body.innerHTML = `<script src="${other}/v1/loader.js" data-bot="${key}"></script>`;
  vi.resetModules();
  await import("./main");
  await vi.advanceTimersByTimeAsync(0);
  expect(get).toHaveBeenCalledExactlyOnceWith(`${other}/api/v1/config/${key}`, expect.anything());
  button().click();
  expect(frame().src).toBe(`${other}/w/${key}`);
  say(ready, chat);
  expect(isOpen()).toBe(false);
  say(ready, other);
  expect(isOpen()).toBe(true);
});

test("the website's own rules can't reach the button", async () => {
  document.head.innerHTML =
    "<style>*{display:none!important;position:static!important;z-index:1!important}</style>";
  await load();
  const style = (hosts()[0] as HTMLElement).style;
  for (const name of ["all", "position", "z-index"]) {
    expect(style.getPropertyPriority(name), name).toBe("important");
  }
  expect(style.zIndex).toBe("2147483647");
});

test("the button stays when the website swaps its body, and comes back when it is removed", async () => {
  await load();
  document.body.replaceWith(document.createElement("body"));
  expect(hosts()).toHaveLength(1);
  // A website that always removes it wins in the end, and doesn't hang.
  for (let i = 0; i < 30; i++) {
    hosts()[0]?.remove();
    await vi.advanceTimersByTimeAsync(0);
    if (i === 0) expect(hosts()).toHaveLength(1);
  }
  expect(hosts()).toHaveLength(0);
});

test("the tag can choose the corner", async () => {
  await load('data-position="left"');
  expect([button().className, panel().className]).toEqual(["left", "left"]);
});

test.each([
  ["96", "96px"],
  ["0", "0px"],
  ["200", "200px"],
  // Anything else counts as not given: the ready-made height stays.
  ["201", ""],
  ["1000", ""],
  ["-5", ""],
  ["96px", ""],
  ["9.5", ""],
  ["1e2", ""],
  ["", ""],
  ["9;color:red", ""],
])("data-bottom=%s lifts the button by %s", async (bottom, lifted) => {
  await load(`data-bottom="${bottom}"`);
  expect((hosts()[0] as HTMLElement).style.getPropertyValue("--pr-bottom")).toBe(lifted);
});

test("the button, its note and the window on a computer use that height, a phone's whole screen doesn't", async () => {
  const { style } = await import("./style");
  const rule = (name: string) => style.split(`\n${name}{`)[1]?.split("}")[0];
  expect(rule(":host")).toContain("--pr-bottom:20px");
  const safe = "env(safe-area-inset-bottom,0px)";
  // On a phone held sideways 200 would put them over the top edge.
  expect(rule("button,p")).toBe("--at:min(var(--pr-bottom),max(20px,100vh - 150px))");
  expect(rule("button")).toContain(`bottom:calc(var(--at) + ${safe})`);
  expect(rule("p")).toContain(`bottom:calc(var(--at) + 72px + ${safe})`);
  // What it is lifted by, the window loses in height, so its top stays on a low screen.
  expect(rule("div")).toContain("bottom:var(--low)");
  expect(rule("div")).toContain("height:min(640px,100vh - 20px - var(--low))");
  expect(rule("div.full")).toContain("bottom:auto");
});

test("the chat opens when its window is ready, gets the bot's look, and gives the cursor back", async () => {
  history.replaceState({}, "", "/shipping?email=priya@example.com#top");
  await load();
  button().click();
  expect(frame().src).toBe(`${chat}/w/${key}`);
  expect(button().getAttribute("aria-label")).toBe("Opening the chat");
  expect(panel().classList.contains("open")).toBe(false);

  const post = vi.spyOn(frame().contentWindow as Window, "postMessage");
  say(hello);
  expect(isOpen()).toBe(false);
  say(ready);
  expect(isOpen()).toBe(true);
  expect(button().hidden).toBe(true);
  expect(root?.activeElement).toBe(frame());
  const pageUrl = `${location.origin}/shipping`;
  const init = { type: "pr:init", v: 1, pageUrl, open: true, config };
  expect(post).toHaveBeenCalledExactlyOnceWith(init, chat);

  say(closed);
  expect([isOpen(), button().hidden]).toEqual([false, false]);
  expect(root?.activeElement).toBe(button());

  const same = frame();
  button().click();
  expect(isOpen()).toBe(false);
  say(ready);
  expect([isOpen(), frame()]).toEqual([true, same]);
  expect(post).toHaveBeenCalledTimes(2);
});

test("only our own window is heard", async () => {
  await load();
  button().click();
  say(hello, "https://evil.example");
  say(hello, chat, window);
  say(ready, "https://evil.example");
  say(ready, chat, window);
  for (const data of [null, "pr:hello", { type: "pr:close" }]) say(data);
  expect(panel().classList.contains("open")).toBe(false);
});

const busy = "The chat is busy. Please try again in a minute.";
test("a window that never comes gives the button back with a word, and the next tap tries again", async () => {
  await load();
  button().click();
  button().click();
  await vi.advanceTimersByTimeAsync(14_999);
  expect([button().getAttribute("aria-busy"), note()]).toEqual(["true", ""]);
  await vi.advanceTimersByTimeAsync(1);
  expect([frame(), button().getAttribute("aria-busy"), note()]).toEqual([null, "false", busy]);
  expect(warn).toHaveBeenCalledOnce();
  open();
  expect([isOpen(), note()]).toEqual([true, ""]);
});

test("a page without our script, when our server is in trouble, doesn't take the whole time", async () => {
  await load();
  button().click();
  frame().dispatchEvent(new Event("load"));
  await vi.advanceTimersByTimeAsync(3000);
  expect([frame(), note()]).toEqual([null, busy]);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(note()).toBe("");
});

test("a window that says hello but can't draw never covers the website", async () => {
  phone = true;
  await load();
  button().click();
  frame().dispatchEvent(new Event("load"));
  say(hello);
  frame().dispatchEvent(new Event("load")); // either can come first
  await vi.advanceTimersByTimeAsync(14_000);
  expect(frame()).not.toBeNull();
  expect([isOpen(), document.documentElement.style.overflow, document.body.inert]).toEqual([
    false,
    "",
    false,
  ]);
  await vi.advanceTimersByTimeAsync(1000);
  expect([frame(), note()]).toEqual([null, busy]);
});

test("an open window that dies lets the website go, one that answers stays", async () => {
  phone = true;
  await load();
  open();
  const post = vi.spyOn(frame().contentWindow as Window, "postMessage");
  for (let i = 0; i < 10; i++) {
    await vi.advanceTimersByTimeAsync(5000);
    say(ready);
  }
  expect(post).toHaveBeenCalledWith({ type: "pr:ping", v: 1 }, chat);
  expect(isOpen()).toBe(true);
  // Nobody looks at the page: timers are slow there, so silence means nothing.
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(isOpen()).toBe(true);
  hidden.mockReturnValue(false);
  await vi.advanceTimersByTimeAsync(20_000);
  expect([isOpen(), frame(), note()]).toEqual([false, null, busy]);
  expect([document.documentElement.style.overflow, document.body.inert]).toEqual(["", false]);
});

test("a window that died while it was closed is loaded anew", async () => {
  await load();
  open();
  say(closed);
  const old = frame();
  button().click();
  await vi.advanceTimersByTimeAsync(3000);
  expect(frame()).not.toBe(old);
  say(hello);
  say(ready);
  expect(isOpen()).toBe(true);
});

test("on a phone the page behind stands still, and is as before after closing", async () => {
  phone = true;
  const page = document.documentElement;
  page.style.setProperty("overflow-y", "scroll", "important");
  vi.stubGlobal("scrollY", 700);
  await load();
  open();
  expect(panel().classList.contains("full")).toBe(true);
  expect(panel().getAttribute("aria-modal")).toBe("true");
  // Tab can't get behind the chat.
  expect(document.body.inert).toBe(true);
  expect(page.style.overflowY).toBe("hidden");
  say(closed);
  expect(page.style.overflowY).toBe("scroll");
  expect(page.style.overflowX).toBe("");
  expect(document.body.inert).toBe(false);
  expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ left: 0, top: 700, behavior: "instant" });
});

test("turning the phone, or making the window smaller, changes between panel and full screen", async () => {
  await load();
  const state = () => [
    panel().classList.contains("full"),
    document.documentElement.style.overflow,
    document.body.inert,
  ];
  phone = true;
  rotated();
  expect(state()).toEqual([false, "", false]); // closed: nothing to do
  phone = false;
  open();
  expect(state()).toEqual([false, "", false]);
  phone = true;
  rotated();
  expect(state()).toEqual([true, "hidden", true]);
  phone = false;
  rotated();
  expect(state()).toEqual([false, "", false]);
});

test("a script in the head waits until the page is there, but not for ever", async () => {
  const state = vi.spyOn(document, "readyState", "get").mockReturnValue("loading");
  await load();
  document.dispatchEvent(new Event("DOMContentLoaded"));
  await vi.advanceTimersByTimeAsync(100);
  expect(hosts()).toHaveLength(0);
  window.dispatchEvent(new Event("load"));
  await vi.advanceTimersByTimeAsync(0);
  expect(hosts()).toHaveLength(1);

  leave();
  state.mockReturnValue("interactive");
  await load();
  await vi.advanceTimersByTimeAsync(9999);
  expect(hosts()).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(1);
  expect(hosts()).toHaveLength(1);
});

test("the button has its styles, also in browsers that can't share a style sheet", async () => {
  await load();
  const [sheet] = root?.adoptedStyleSheets ?? [];
  const rule = [...(sheet?.cssRules ?? [])].find(({ cssText }) => cssText.startsWith("button {"));
  expect(rule?.cssText).toContain("position: fixed");
  expect(root?.querySelector("style")).toBeNull();

  leave();
  vi.stubGlobal("CSSStyleSheet", undefined);
  await load();
  expect(root?.querySelector("style")?.textContent).toContain("button{position:fixed;");
  // The element says which one it is, and "auto" leaves it to the phone.
  const css = root?.querySelector("style")?.textContent;
  expect(css).toContain(":host([data-chat-theme=dark]){--pr-paper:#263241;");
  expect(css).toContain(
    "@media (prefers-color-scheme:dark){:host([data-chat-theme=auto]){--pr-paper:#263241;",
  );
  // It pulses only for visitors who don't mind.
  expect(css).toContain(
    "@media (prefers-reduced-motion:no-preference){button[aria-busy=true] svg{animation:",
  );
  // The chat has the round corners of its design, but none on a phone's whole screen.
  for (const [design, round] of [
    ["clean", 16],
    ["friendly", 32],
    ["bold", 6],
  ]) {
    expect(css).toContain(`:host([data-chat-design=${design}]){--pr-round:${round}px`);
  }
  expect(css).toMatch(/\ndiv\{[^}]*;border-radius:var\(--pr-round\);/);
  expect(css).toMatch(/\ndiv\.full\{[^}]*;border-radius:0\}/);
});

test("data-open never covers a phone, and doesn't come again after the visitor closed it", async () => {
  phone = true;
  await load('data-open="true"');
  expect(frame()).toBeNull();

  phone = false;
  leave();
  await load('data-open="true"');
  say(hello);
  say(ready);
  expect(isOpen()).toBe(true);
  say(closed);
  leave();
  await load('data-open="true"');
  expect(frame()).toBeNull();
  open();
  expect(isOpen()).toBe(true);
});

test("data-open opens it without taking the cursor", async () => {
  await load('data-open="true"');
  const post = vi.spyOn(frame().contentWindow as Window, "postMessage");
  say(hello);
  say(ready);
  expect(isOpen()).toBe(true);
  expect(root?.activeElement).toBeNull();
  expect(post.mock.calls[0]?.[0]).toMatchObject({ open: false });
});
