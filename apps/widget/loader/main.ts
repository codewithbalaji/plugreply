import { words } from "@plugreply/shared/i18n/en";
import type { BotConfig } from "@plugreply/shared/schemas/chat";
import { safeColor, textOn } from "../color";
import type { FromWindow, ToWindow } from "../messages";
import { style } from "./style";

declare const VERSION: string;
declare global {
  interface Window {
    PlugReply?: { version: string };
  }
}

/** After this many milliseconds without a sign of life, the chat window isn't coming. */
const patience = 15_000;

let warned = false;
function warn(why: unknown) {
  if (!warned) console.warn("PlugReply: the chat can't open on this page.", why);
  warned = true;
}

/** `chat` is our own address, taken from the script's. */
function addButton(chat: string, key: string, tag: DOMStringMap, config: BotConfig) {
  const page = document.documentElement;
  const color = safeColor(config.look.color);
  const text = (config.look.buttonText ?? "").slice(0, 20);
  const side = /^(left|right)$/.test(tag.position ?? "") ? tag.position : config.look.position;
  const label = text ? `${words.openChat}: ${text}` : words.openChat;

  // Its own kind of element, so a website's rules for div or button don't reach it. "important" beats the rest.
  const host = document.createElement("plugreply-chat");
  const own = { all: "initial", position: "fixed", "z-index": "2147483647" };
  for (const [name, value] of Object.entries(own)) host.style.setProperty(name, value, "important");
  host.style.setProperty("--back", color);
  host.style.setProperty("--text", textOn(color));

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
  button.append(text);

  const panel = root.appendChild(document.createElement("div"));
  panel.className = button.className;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", config.name);

  let frame: HTMLIFrameElement | null = null;
  let timer = 0;
  let loading = false;
  let opened = false;
  let byVisitor = false;
  let unlock: (() => void) | null = null;
  const small = matchMedia("(max-width:600px),(max-height:480px)");
  const view = window.visualViewport;

  function waiting(yes: boolean) {
    clearTimeout(timer);
    loading = yes;
    button.setAttribute("aria-busy", String(yes));
    button.setAttribute("aria-label", yes ? words.openingChat : label);
  }

  /** The website behind a full-screen chat stays where it is. */
  function lock() {
    const { scrollX: left, scrollY: top } = window;
    const { href } = location;
    const before = ["overflow-x", "overflow-y"].map(
      (name) =>
        [name, page.style.getPropertyValue(name), page.style.getPropertyPriority(name)] as const,
    );
    page.style.setProperty("overflow", "hidden", "important");
    return () => {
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

  function show() {
    waiting(false);
    opened = true;
    button.hidden = true;
    panel.classList.add("open");
    resize();
    if (byVisitor) frame?.focus();
    // What comes after ? or # can hold a name or an email.
    const pageUrl = location.origin + location.pathname;
    const init: ToWindow = { type: "pr:init", v: 1, pageUrl, open: byVisitor, config };
    frame?.contentWindow?.postMessage(init, chat);
  }

  function open(visitor: boolean) {
    byVisitor = visitor;
    if (frame) {
      if (!loading) show();
      return;
    }
    // The panel appears when the window says hello, so nobody looks at an empty box.
    waiting(true);
    frame = document.createElement("iframe");
    frame.title = config.name;
    frame.src = `${chat}/w/${key}`;
    panel.append(frame);
    timer = window.setTimeout(() => {
      waiting(false);
      frame?.remove();
      frame = null;
      warn("The chat window didn't load.");
    }, patience);
  }

  function close() {
    opened = false;
    panel.classList.remove("open");
    resize();
    button.hidden = false;
    button.focus({ preventScroll: true });
  }

  button.addEventListener("click", () => open(true));
  small.addEventListener("change", resize);
  view?.addEventListener("resize", resize);
  view?.addEventListener("scroll", resize);
  window.addEventListener("message", (event) => {
    if (!frame || event.source !== frame.contentWindow || event.origin !== chat) return;
    const message = event.data as FromWindow | null;
    // hello can come again: the browser loads the window anew when a website moves our element.
    if (message?.type === "pr:hello" && (opened || loading)) show();
    if (message?.type === "pr:resize" && message.state === "closed" && opened) close();
  });

  // Next to <body>, not in it: websites that change pages by swapping the body keep the button and the chat.
  page.append(host);
  let again = 20; // never fight for ever with a website that removes it
  new MutationObserver(() => {
    if (!host.isConnected && again-- > 0) page.append(host);
  }).observe(page, { childList: true });

  if (tag.open === "true") open(false);
}

async function start() {
  const script =
    document.currentScript ?? document.querySelector("script[data-bot][src*='/v1/loader.js']");
  if (!(script instanceof HTMLScriptElement)) throw new Error("Our line has changed.");
  const chat = new URL(script.src).origin;
  const key = script.dataset.bot ?? "";
  if (!/^pk_[0-9a-f]{36}$/.test(key)) throw new Error("data-bot is missing or wrong.");

  const response = await fetch(`${chat}/api/v1/config/${key}`, { credentials: "omit" });
  if (!response.ok) throw new Error("This website isn't in the owner's list, or the bot is off.");
  const config: BotConfig = await response.json();
  if (document.readyState === "loading") {
    await new Promise((ready) => document.addEventListener("DOMContentLoaded", ready));
  }
  addButton(chat, key, script.dataset, config);
}

if (!window.PlugReply) {
  window.PlugReply = { version: VERSION };
  start().catch(warn);
}
