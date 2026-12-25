import { textOn } from "@plugreply/shared/color";
import { render } from "preact";
import type { FromWindow } from "../messages";
import { App, composing } from "./app";
import { Chat } from "./chat";
import { type Look, readInit } from "./config";
import { humanCheck } from "./turnstile";

function start(root: HTMLElement) {
  const { key: publicKey = "", turnstile = "", privacy = "", preview } = root.dataset;
  const tryOut = preview === "true";
  const page = document.documentElement;
  const humanBox = { current: null as HTMLDivElement | null };
  let origin = "";
  let look: Look | undefined;
  let chat: Chat | undefined;
  let opens = 0;

  const dark = matchMedia("(prefers-color-scheme:dark)");
  const paint = () => {
    const theme = look?.theme ?? "auto";
    page.dataset.theme = theme === "auto" ? (dark.matches ? "dark" : "light") : theme;
  };
  paint();
  dark.addEventListener("change", paint);

  const say = (message: FromWindow, to: string) => window.parent.postMessage(message, to);
  // Android's Back button closes the chat, where the browser has a way that leaves the website's history alone.
  let back: CloseWatcher | null = null;
  const close = () => {
    back?.destroy();
    back = null;
    say({ type: "pr:resize", v: 1, state: "closed" }, origin);
  };
  function watchBack() {
    if (tryOut || back || !("CloseWatcher" in window)) return;
    back = new CloseWatcher();
    back.onclose = close;
  }

  function draw() {
    if (!chat || !look) return;
    const props = { look, chat, opens, humanBox, privacy, close: tryOut ? null : close };
    render(<App {...props} ownHost={new URL(origin).host} offline={!navigator.onLine} />, root);
  }

  window.addEventListener("message", (event) => {
    // Only the page around us, and never another one later. An advert on that page isn't its parent.
    if (event.source !== window.parent || !/^https?:\/\//.test(event.origin)) return;
    if (origin && event.origin !== origin) return;
    if (chat && event.data?.type === "pr:ping") say({ type: "pr:ready", v: 1 }, origin);
    const init = readInit(event.data, event.origin);
    if (!init) return;
    origin = event.origin;
    // A look that isn't saved yet comes only in a try-out. A real chat keeps the one it began with.
    if (tryOut || !look) look = init.look;
    paint();
    if (init.open) opens++;
    page.dataset.design = look.design;
    page.style.setProperty("--bot", look.color);
    page.style.setProperty("--on-bot", textOn(look.color));
    const first = !chat;
    chat ??= new Chat({
      publicKey,
      origin,
      tryOut,
      fresh: tryOut && init.fresh,
      changed: draw,
      humanCheck: () => humanCheck(humanBox.current as HTMLDivElement, turnstile),
    });
    chat.pageUrl = init.pageUrl;
    chat.accessToken = init.accessToken;
    draw();
    // Only now may the page show us: if anything above fails, nobody is stuck in an empty window.
    say({ type: "pr:ready", v: 1 }, origin);
    watchBack();
    if (first) chat.begin();
  });
  window.addEventListener("online", draw);
  window.addEventListener("offline", draw);
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || composing(event) || !origin) return;
    event.preventDefault();
    close();
  });

  say({ type: "pr:hello", v: 1 }, "*");
}

const root = document.getElementById("app");
if (root) start(root);
