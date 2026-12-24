// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, expect, test, vi } from "vitest";

const { JSDOM } = createRequire(import.meta.url)("jsdom");
const key = `pk_${"a1".repeat(18)}`;
const site = "https://kaveri.example";
const chat = "https://chat.example";
const config = {
  name: "Kaveri Help",
  storeName: "श्री Crafts",
  look: { color: "#0F766E", position: "right" },
};
const folder = mkdtempSync(join(tmpdir(), "plugreply-widget-"));

beforeAll(() => {
  execFileSync(process.execPath, [fileURLToPath(new URL("build.mjs", import.meta.url)), folder]);
});

afterAll(() => rmSync(folder, { recursive: true }));

/** A page in a browser without the functions that came after Chrome 80 and Safari 14. */
function oldPhone(html: string, url: string) {
  const { window } = new JSDOM(html, { url, runScripts: "outside-only", pretendToBeVisual: true });
  window.eval(`
    for (const type of [Array, String, Uint8Array]) delete type.prototype.at;
    for (const name of ["findLast", "findLastIndex", "toSorted", "toReversed", "with", "group"])
      delete Array.prototype[name];
    delete String.prototype.replaceAll;
    delete Object.hasOwn; delete Object.groupBy; delete Promise.any; delete Promise.withResolvers;
    delete URL.canParse; delete URL.parse;
    delete Object.getPrototypeOf(crypto).randomUUID;
    delete AbortSignal.timeout; delete AbortSignal.any;
    for (const name of ["structuredClone", "requestIdleCallback", "CloseWatcher", "CSSStyleSheet"])
      delete window[name];
    delete Intl.Segmenter;
  `);
  // These phones have both. jsdom doesn't.
  class ResizeObserver {
    observe() {}
    disconnect() {}
  }
  const matchMedia = () => ({ addEventListener() {} });
  Object.assign(window, { TextDecoder, matchMedia, ResizeObserver });
  window.scrollTo = () => {};
  return window;
}

test("the built window works on an old phone, from the first question to a new chat", async () => {
  const html = `<div id="app" data-key="${key}" data-turnstile="site-key" data-preview="false"></div>`;
  const window = oldPhone(html, `${chat}/w/${key}`);
  expect(window.eval("[typeof crypto.randomUUID, typeof [].at, typeof [].findLast]")).toEqual(
    window.eval(`["undefined", "undefined", "undefined"]`),
  );
  const told = vi.fn();
  window.postMessage = told;
  window.turnstile = {
    render: (_box: unknown, options: { callback: (token: string) => void }) => {
      options.callback("token");
      return "id";
    },
    remove() {},
  };
  window.document.head.append = (script: { onload: () => void }) => script.onload();
  const asked: { clientMessageId: string }[] = [];
  const answers = [
    new Response('event: delta\ndata: {"text":"- **One**\\n- Two"}\n\nevent: done\ndata: {}\n\n'),
    Response.json({ error: { code: "INTERNAL", message: "Trouble." } }, { status: 500 }),
    Response.json({ error: { code: "CHAT_TOO_LONG" } }, { status: 409 }),
  ];
  const consentText = "By sharing, you agree.";
  const leadForm = { when: "start", consentText };
  const session = { token: "t", expiresAt: "", conversationId: "c", history: [], leadForm };
  window.fetch = async (path: string, init: { body: string }) => {
    if (path.endsWith("/session")) return Response.json(session);
    if (path.endsWith("/leads")) return Response.json({ saved: init.body.includes(consentText) });
    asked.push(JSON.parse(init.body));
    return answers.shift();
  };

  window.eval(readFileSync(join(folder, "window/window.js"), "utf8"));
  const data = { type: "pr:init", v: 1, pageUrl: `${site}/`, open: true, config };
  window.dispatchEvent(new window.MessageEvent("message", { data, origin: site, source: window }));
  expect(told).toHaveBeenLastCalledWith({ type: "pr:ready", v: 1 }, site);

  const { document } = window;
  const seen = (text: string) =>
    vi.waitFor(() => expect(document.body.textContent).toContain(text), { timeout: 3000 });
  const press = (name: string) => {
    const buttons: HTMLButtonElement[] = [...document.querySelectorAll("button")];
    buttons.find((button) => (button.ariaLabel ?? button.textContent) === name)?.click();
  };
  const ask = async (text: string) => {
    const box = document.querySelector("textarea");
    box.value = text;
    box.dispatchEvent(new window.Event("input", { bubbles: true }));
    await vi.waitFor(() => expect(document.querySelector(".send").disabled).toBe(false));
    press("Send");
  };
  await seen(consentText);
  const phone = document.querySelector("input[type=tel]");
  phone.value = "98765 43210";
  phone.dispatchEvent(new window.Event("input", { bubbles: true }));
  await new Promise((drawn) => setTimeout(drawn, 50));
  press("Send my details");
  await seen("Thank you. श्री Crafts has your details now.");
  await ask("First?");
  await seen("OneTwo");
  expect(document.querySelector("header").textContent).toBe("श्रीKaveri HelpReplies instantly");
  expect(document.querySelectorAll("time")).toHaveLength(2);
  expect(asked[0]?.clientMessageId).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  );
  await ask("Second?");
  await seen("Trouble.");
  press("Try again");
  await seen("This chat is full.");
  press("Start a new chat");
  await vi.waitFor(() => expect(document.querySelector("textarea").value).toBe("Second?"));
  window.close();
});

test.each(["window/window.css", "v1/loader.js"])(
  "%s has no gap in a flex box: these phones don't know it, and things would touch",
  (file) => {
    const rules = readFileSync(join(folder, file), "utf8").match(/\{[^{}]*\}/g) ?? [];
    expect(rules.filter((rule) => /display:(inline-)?flex/.test(rule)).length).toBeGreaterThan(0);
    const gaps = rules.filter((rule) => /[{;\s](row-|column-)?gap:/.test(rule));
    expect(gaps.filter((rule) => !rule.includes("display:grid"))).toEqual([]);
  },
);

test("the built button works on an old phone", async () => {
  const src = `${chat}/v1/loader.js`;
  const window = oldPhone(`<script src="${src}" data-bot="${key}"></script>`, `${site}/`);
  let root: ShadowRoot | undefined;
  const attach = window.Element.prototype.attachShadow;
  window.Element.prototype.attachShadow = function (init: ShadowRootInit) {
    root = attach.call(this, init);
    return root;
  };
  window.fetch = async () => Response.json(config);
  window.eval(readFileSync(join(folder, "v1/loader.js"), "utf8"));
  await vi.waitFor(() => expect(root?.querySelector("button")).toBeTruthy());
  root?.querySelector("button")?.click();
  const source = root?.querySelector("iframe")?.contentWindow;
  const say = (type: string) =>
    window.dispatchEvent(
      new window.MessageEvent("message", { data: { type, v: 1 }, origin: chat, source }),
    );
  say("pr:hello");
  say("pr:ready");
  expect(root?.querySelector("div")?.className).toContain("open");
  window.close();
});
