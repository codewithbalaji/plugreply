"use client";

import { useEffect, useRef } from "react";
import { env } from "../env";

type Turnstile = {
  render(element: HTMLElement, options: Record<string, unknown>): string;
  remove(id: string): void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let loading: Promise<void> | undefined;
function load() {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.onload = () => resolve();
    script.onerror = () => {
      loading = undefined; // try again next time
      reject();
    };
    document.head.append(script);
  });
  return loading;
}

/** Cloudflare's check that a person is asking. Mostly invisible. Each token works once: change `key` for a new one. */
export function HumanCheck(props: {
  onToken: (token: string | undefined) => void;
  /** It couldn't load or didn't work. A new `key` loads it again. Like `onToken`, the same function each time. */
  onFailed?: (failed: true) => void;
}) {
  const { onToken, onFailed } = props;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id: string | undefined;
    let gone = false;
    load().then(
      () => {
        if (gone || !box.current) return;
        id = window.turnstile?.render(box.current, {
          sitekey: env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
          appearance: "interaction-only",
          theme: document.documentElement.dataset.theme,
          callback: onToken,
          "expired-callback": () => onToken(undefined),
          "error-callback": () => {
            onToken(undefined);
            onFailed?.(true);
            return true; // we tell the owner ourselves
          },
        });
      },
      () => {
        if (!gone) onFailed?.(true);
      },
    );
    return () => {
      gone = true;
      if (id) window.turnstile?.remove(id);
    };
  }, [onToken, onFailed]);
  return <div ref={box} />;
}
