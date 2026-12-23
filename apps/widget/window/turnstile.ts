import { Failure } from "./failure";

type Turnstile = {
  render(box: HTMLElement, options: Record<string, unknown>): string;
  remove(id: string): void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const failed = () => new Failure("TURNSTILE_FAILED");
let loading: Promise<Turnstile> | null = null;

const load = () =>
  (loading ??= new Promise<Turnstile>((loaded, fail) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.onload = () => (window.turnstile ? loaded(window.turnstile) : fail(failed()));
    script.onerror = () => {
      loading = null; // the next question tries again
      script.remove();
      fail(failed());
    };
    document.head.append(script);
  }));

/** Cloudflare's human check. It shows in `box` only when the visitor has to do something. Each token works once. */
export async function humanCheck(box: HTMLElement, sitekey: string): Promise<string> {
  const turnstile = await load();
  let id: string | undefined;
  try {
    return await new Promise<string>((passed, fail) => {
      const stop = () => {
        fail(failed());
        return true; // we show our own words
      };
      id = turnstile.render(box, {
        sitekey,
        appearance: "interaction-only",
        size: "flexible",
        theme: document.documentElement.dataset.theme,
        callback: passed,
        "error-callback": stop,
        "unsupported-callback": stop,
      });
    });
  } finally {
    if (id) turnstile.remove(id);
  }
}
