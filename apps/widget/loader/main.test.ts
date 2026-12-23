import { afterEach, beforeEach, expect, test, vi } from "vitest";

const chat = "https://chat.example";
const key = `pk_${"a1".repeat(18)}`;
const config = {
  name: "Kaveri Help",
  look: { color: "#FFE600", position: "right", logoUrl: null, buttonText: null as string | null },
};

let root: ShadowRoot | undefined;
let phone = false;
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
  vi.stubGlobal("matchMedia", () => ({ matches: phone, addEventListener: () => {} }));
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

afterEach(() => {
  for (const observer of observers.splice(0)) observer.disconnect();
  for (const args of listeners.splice(0)) window.removeEventListener(...args);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  for (const host of hosts()) host.remove();
  document.documentElement.removeAttribute("style");
  document.head.innerHTML = document.body.innerHTML = "";
  delete window.PlugReply;
});

const hosts = () => [...document.querySelectorAll("plugreply-chat")];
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
const closed = { type: "pr:resize", v: 1, state: "closed" };

test("one button, with a label and colours that can be read, and nothing else until the first tap", async () => {
  await load();
  expect(get).toHaveBeenCalledExactlyOnceWith(`${chat}/api/v1/config/${key}`, expect.anything());
  expect(button().getAttribute("aria-label")).toBe("Open chat");
  expect(hosts()[0]?.getAttribute("style")).toContain("--back: #FFE600; --text: #000000");
  expect(frame()).toBeNull();
  expect(window.PlugReply).toEqual({ version: "test" });
});

test("the button's own words are part of its label", async () => {
  const look = { ...config.look, buttonText: "<b>Need help?</b>" };
  get.mockImplementation(async () => Response.json({ ...config, look }));
  await load();
  expect(button().getAttribute("aria-label")).toBe("Open chat: <b>Need help?</b>");
  expect(button().querySelector("b")).toBeNull();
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
  expect(hosts()).toEqual([]);
  expect(warn).toHaveBeenCalledOnce();
});

test("a wrong key asks nothing", async () => {
  await load("", "pk_../../evil");
  expect([hosts().length, get.mock.calls.length, warn.mock.calls.length]).toEqual([0, 0, 1]);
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

test("the chat opens when its window is ready, gets the bot's look, and gives the cursor back", async () => {
  history.replaceState({}, "", "/shipping?email=priya@example.com#top");
  await load();
  button().click();
  expect(frame().src).toBe(`${chat}/w/${key}`);
  expect(button().getAttribute("aria-label")).toBe("Opening the chat");
  expect(panel().classList.contains("open")).toBe(false);

  const post = vi.spyOn(frame().contentWindow as Window, "postMessage");
  say(hello);
  expect(panel().classList.contains("open")).toBe(true);
  expect(button().hidden).toBe(true);
  expect(root?.activeElement).toBe(frame());
  const pageUrl = `${location.origin}/shipping`;
  const init = { type: "pr:init", v: 1, pageUrl, open: true, config };
  expect(post).toHaveBeenCalledExactlyOnceWith(init, chat);

  say(closed);
  expect([panel().classList.contains("open"), button().hidden]).toEqual([false, false]);
  expect(root?.activeElement).toBe(button());

  const same = frame();
  button().click();
  expect(frame()).toBe(same);
  expect(post).toHaveBeenCalledTimes(2);
});

test("only our own window is heard", async () => {
  await load();
  button().click();
  say(hello, "https://evil.example");
  say(hello, chat, window);
  for (const data of [null, "pr:hello", { type: "pr:close" }]) say(data);
  expect(panel().classList.contains("open")).toBe(false);
});

test("a window that never comes gives the button back, and the next tap tries again", async () => {
  await load();
  button().click();
  button().click();
  await vi.advanceTimersByTimeAsync(15_000);
  expect(frame()).toBeNull();
  expect(button().getAttribute("aria-busy")).toBe("false");
  expect(warn).toHaveBeenCalledOnce();
  button().click();
  say(hello);
  expect(panel().classList.contains("open")).toBe(true);
});

test("on a phone the page behind stands still, and is as before after closing", async () => {
  phone = true;
  const page = document.documentElement;
  page.style.setProperty("overflow-y", "scroll", "important");
  vi.stubGlobal("scrollY", 700);
  await load();
  button().click();
  say(hello);
  expect(panel().classList.contains("full")).toBe(true);
  expect(panel().getAttribute("aria-modal")).toBe("true");
  expect(page.style.overflowY).toBe("hidden");
  say(closed);
  expect(page.style.overflowY).toBe("scroll");
  expect(page.style.overflowX).toBe("");
  expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ left: 0, top: 700, behavior: "instant" });
});

test("data-open opens it without taking the cursor", async () => {
  await load('data-open="true"');
  const post = vi.spyOn(frame().contentWindow as Window, "postMessage");
  say(hello);
  expect(panel().classList.contains("open")).toBe(true);
  expect(root?.activeElement).toBeNull();
  expect(post.mock.calls[0]?.[0]).toMatchObject({ open: false });
});
