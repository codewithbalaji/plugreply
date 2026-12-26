import { cut, safeColor, safeDesign, safeTheme, textOn } from "@bellreply/shared/color";
import { words } from "@bellreply/shared/i18n/en";
import { limits } from "@bellreply/shared/limits";
import type { BotConfig } from "@bellreply/shared/schemas/chat";
import type { FromWindow, Init, ToWindow } from "../messages";
import { style } from "./style";

declare const VERSION: string;
declare global {
  interface Window {
    BellReply?: { version: string };
  }
}

/** So many milliseconds the chat window gets to come up. */
const patience = 15_000;
/** And so many when its page is there but hasn't said a word, or when it was open before. */
const shortPatience = 3000;
/** How often an open window must say that it lives. After three times without an answer it is gone. */
const heartbeat = 5000;
/** A picture that never comes doesn't keep the button away for ever. */
const slowPage = 10_000;
/** The most that data-bottom may lift the button, in pixels. */
const highest = 200;
/** In the website's own storage, for data-open: the visitor closed the chat during this visit. */
const closedMark = "bellreply-closed";

let warned = false;
function warn(why: unknown) {
  if (!warned) console.warn("BellReply: the chat can't open on this page.", why);
  warned = true;
}

/** `chat` is our own address, taken from the script's. */
function addButton(chat: string, key: string, tag: DOMStringMap, config: BotConfig) {
  const page = document.documentElement;
  const color = safeColor(config.look.color);
  const text = cut(config.look.buttonText ?? "", limits.buttonText);
  const side = /^(left|right)$/.test(tag.position ?? "") ? tag.position : config.look.position;
  const label = text ? `${words.openChat}: ${text}` : words.openChat;

  // Its own kind of element, so a website's rules for div or button don't reach it. "important" beats the rest.
  const host = document.createElement("bellreply-chat");
  const own = { all: "initial", position: "fixed", "z-index": "2147483647" };
  for (const [name, value] of Object.entries(own)) host.style.setProperty(name, value, "important");
  host.style.setProperty("--back", color);
  host.style.setProperty("--text", textOn(color));
  // For websites with something of their own in our corner, like a WhatsApp button.
  const bottom = tag.bottom ?? "";
  if (/^\d{1,3}$/.test(bottom) && Number(bottom) <= highest) {
    host.style.setProperty("--pr-bottom", `${bottom}px`);
  }
  host.dataset.chatTheme = safeTheme(config.look.theme);
  host.dataset.chatDesign = safeDesign(config.look.design);

  const root = host.attachShadow({ mode: "closed" });
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(style);
    root.adoptedStyleSheets = [sheet]; // allowed on websites that forbid <style>
  } catch {
    root.appendChild(document.createElement("style")).textContent = style; // before Safari 16.4
  }

  const button = root.appendChild(document.createElement("button"));
  button.type = "button";
  button.className = side === "left" ? "left" : "right";
  button.setAttribute("aria-label", label);
  const svg = "http://www.w3.org/2000/svg";
  const icon = button.appendChild(document.createElementNS(svg, "svg"));
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  icon
    .appendChild(document.createElementNS(svg, "path"))
    .setAttribute("d", "M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12z");
  if (text) button.appendChild(document.createElement("span")).textContent = text;

  const panel = root.appendChild(document.createElement("div"));
  panel.className = button.className;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", config.name);

  const note = root.appendChild(document.createElement("p"));
  note.className = button.className;
  note.setAttribute("role", "alert");

  let frame: HTMLIFrameElement | null = null;
  let timer = 0;
  let pulse = 0;
  let silent = 0;
  let greeted = false;
  let loading = false;
  let opened = false;
  let byVisitor = false;
  let unlock: (() => void) | null = null;
  const small = matchMedia("(max-width:600px),(max-height:480px)");
  const view = window.visualViewport;

  function limit(ms: number, late: () => void) {
    clearTimeout(timer);
    timer = window.setTimeout(late, ms);
  }

  function waiting(yes: boolean) {
    clearTimeout(timer);
    loading = yes;
    note.textContent = "";
    button.setAttribute("aria-busy", String(yes));
    button.setAttribute("aria-label", yes ? words.openingChat : label);
  }

  /** The website behind a full-screen chat stays where it is. */
  function lock() {
    const { scrollX: left, scrollY: top } = window;
    const { href } = location;
    // Tab stays in the chat. Old browsers don't know inert, and ignore it.
    const { body } = document;
    const wasInert = body.inert;
    body.inert = true;
    const before = ["overflow-x", "overflow-y"].map(
      (name) =>
        [name, page.style.getPropertyValue(name), page.style.getPropertyPriority(name)] as const,
    );
    page.style.setProperty("overflow", "hidden", "important");
    return () => {
      body.inert = wasInert;
      for (const [name, value, priority] of before) {
        page.style.removeProperty(name);
        if (value) page.style.setProperty(name, value, priority);
      }
      if (location.href === href) window.scrollTo({ left, top, behavior: "instant" });
    };
  }

  function resize() {
    const full = opened && small.matches;
    panel.classList.toggle("full", full);
    panel.setAttribute("aria-modal", String(full));
    // The keyboard covers part of the screen, so the chat takes only what is left.
    panel.style.top = full && view ? `${view.offsetTop}px` : "";
    panel.style.height = full && view ? `${view.height * view.scale}px` : "";
    if (full && !unlock) unlock = lock();
    if (!full && unlock) {
      unlock();
      unlock = null;
    }
  }

  const tell = (message: ToWindow) => frame?.contentWindow?.postMessage(message, chat);
  function init() {
    // What comes after ? or # can hold a name or an email.
    const pageUrl = location.origin + location.pathname;
    tell({ type: "pr:init", v: 1, pageUrl, open: byVisitor, config } satisfies Init);
  }

  function open(visitor: boolean) {
    if (loading || opened) return;
    byVisitor = visitor;
    waiting(true);
    if (!frame) return load();
    init();
    // A phone can throw away a window that nobody looks at. Then a new one takes its place.
    limit(shortPatience, load);
  }

  function load() {
    frame?.remove();
    const mine = document.createElement("iframe");
    frame = mine;
    frame.title = config.name;
    frame.src = `${chat}/w/${key}`;
    limit(patience, gone);
    // Our script says hello before this. A page without it is only a line of text: our server is in trouble.
    frame.addEventListener("load", () => {
      if (frame === mine && loading && !greeted) limit(shortPatience, gone);
    });
    greeted = false;
    panel.append(frame);
  }

  /** Only when the window has drawn itself: nobody looks at an empty box, or is locked in one. */
  function show() {
    waiting(false);
    opened = true;
    button.hidden = true;
    panel.classList.add("open");
    resize();
    if (byVisitor) frame?.focus();
    silent = 0;
    pulse = window.setInterval(() => {
      if (document.hidden) silent = 0;
      else if (silent++ < 3) tell({ type: "pr:ping", v: 1 });
      else gone();
    }, heartbeat);
  }

  function close() {
    clearInterval(pulse);
    opened = false;
    panel.classList.remove("open");
    resize();
    button.hidden = false;
    button.focus({ preventScroll: true });
  }

  /** The window didn't come, or it died. The website is free again, and the next tap starts a new one. */
  function gone() {
    if (opened) close();
    waiting(false);
    frame?.remove();
    frame = null;
    note.textContent = words.busy;
    limit(10_000, () => {
      note.textContent = "";
    });
    warn("The chat window doesn't answer.");
  }

  button.addEventListener("click", () => open(true));
  small.addEventListener("change", resize);
  view?.addEventListener("resize", resize);
  view?.addEventListener("scroll", resize);
  window.addEventListener("message", (event) => {
    if (!frame || event.source !== frame.contentWindow || event.origin !== chat) return;
    const message = event.data as FromWindow | null;
    // hello can come again: the browser loads the window anew when a website moves our element.
    if (message?.type === "pr:hello" && (opened || loading)) {
      greeted = true;
      if (loading) limit(patience, gone);
      init();
    }
    if (message?.type === "pr:ready") {
      silent = 0;
      if (loading) show();
    }
    if (message?.type === "pr:resize" && message.state === "closed" && opened) {
      close();
      if (tag.open) remember();
    }
  });

  // Next to <body>, not in it: websites that change pages by swapping the body keep the button and the chat.
  page.append(host);
  let again = 20; // never fight for ever with a website that removes it
  new MutationObserver(() => {
    if (!host.isConnected && again-- > 0) page.append(host);
  }).observe(page, { childList: true });

  // Never over a phone's whole screen, and not again after the visitor closed it.
  if (tag.open === "true" && !small.matches && !wasClosed()) open(false);
}

function remember() {
  try {
    sessionStorage.setItem(closedMark, "1");
  } catch {}
}
function wasClosed() {
  try {
    return sessionStorage.getItem(closedMark) !== null;
  } catch {
    return false;
  }
}

/** Frameworks that draw the whole page do it before this, so our element isn't in their way. */
const pageReady = () =>
  new Promise<void>((ready) => {
    if (document.readyState === "complete") return ready();
    window.addEventListener("load", () => ready(), { once: true });
    const late = () => setTimeout(ready, slowPage);
    if (document.readyState === "interactive") late();
    else document.addEventListener("DOMContentLoaded", late);
  });

async function start() {
  const script =
    document.currentScript ?? document.querySelector("script[data-bot][src*='/v1/loader.js']");
  if (!(script instanceof HTMLScriptElement)) throw new Error("Our line has changed.");
  const chat = new URL(script.src).origin;
  const key = script.dataset.bot ?? "";
  if (!/^pk_[0-9a-f]{36}$/.test(key)) throw new Error("data-bot is missing or wrong.");

  const ask = () =>
    fetch(`${chat}/api/v1/config/${key}`, { credentials: "omit" }).catch(() => undefined);
  let response = await ask();
  // Our server's bad moment, or the phone's. A clear no stays a no.
  if (!response || response.status >= 500) {
    await new Promise((done) => setTimeout(done, shortPatience));
    response = await ask();
  }
  if (!response?.ok) {
    // A browser hides our refusal from a website that isn't in the list: then there is no response either.
    throw new Error(
      [403, 404].includes(response?.status ?? 0)
        ? "This website isn't in the owner's list, or the bot is off."
        : "BellReply is busy, or this website isn't in the owner's list, or the bot is off.",
    );
  }
  const config: BotConfig = await response.json();
  await pageReady();
  addButton(chat, key, script.dataset, config);
}

// One button, also when the line is on the page twice.
if (!window.BellReply) {
  window.BellReply = { version: VERSION };
  start().catch(warn);
}
