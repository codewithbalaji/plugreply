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
/** For Cloudflare's script, and then again for a check that asks nothing. */
const patience = 15_000;
/** When the visitor has to do something. */
const visitorPatience = 120_000;

let loading: Promise<Turnstile> | null = null;
const load = () =>
  (loading ??= new Promise<Turnstile>((loaded, fail) => {
    const script = document.createElement("script");
    const stop = () => {
      clearTimeout(timer);
      loading = null; // the next try loads it again
      script.remove();
      fail(failed());
    };
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    // A blocker can answer with an empty script.
    script.onload = () => (window.turnstile ? loaded(window.turnstile) : stop());
    script.onerror = stop;
    const timer = setTimeout(() => window.turnstile || stop(), patience);
    document.head.append(script);
  }));

/** Cloudflare's human check. It shows in `box` only when the visitor has to do something. Each token works once. */
export async function humanCheck(box: HTMLElement, sitekey: string): Promise<string> {
  const turnstile = await load();
  let id: string | undefined;
  let timer = 0;
  try {
    return await new Promise<string>((passed, fail) => {
      const stop = () => {
        fail(failed());
        return true; // we show our own words
      };
      const limit = (ms: number) => {
        clearTimeout(timer);
        timer = window.setTimeout(stop, ms);
      };
      limit(patience);
      id = turnstile.render(box, {
        sitekey,
        appearance: "interaction-only",
        size: "flexible",
        theme: document.documentElement.dataset.theme,
        callback: passed,
        "before-interactive-callback": () => limit(visitorPatience),
        "after-interactive-callback": () => limit(patience),
        "error-callback": stop,
        "timeout-callback": stop,
        "unsupported-callback": stop,
      });
    });
  } catch {
    throw failed();
  } finally {
    clearTimeout(timer);
    if (id) turnstile.remove(id);
  }
}
