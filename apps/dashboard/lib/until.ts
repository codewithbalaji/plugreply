import { useEffect, useState } from "react";

const pollMs = 5000;

/**
 * Asks, and asks again every few seconds until the answer is `enough`. While nobody looks at the tab it waits. When
 * asking fails, it goes on, and what it had stays. Another `about` starts over.
 */
export function useUntil<Answer>(
  about: string,
  ask: (about: string) => Promise<Answer>,
  enough: (answer: Answer) => boolean,
) {
  const [data, setData] = useState<Answer>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: ask and enough are new each time, and don't count
  useEffect(() => {
    let stale = false;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      const found = await ask(about).catch(() => undefined);
      if (stale) return;
      if (found !== undefined) setData(found);
      setFailed(found === undefined);
      if (found === undefined || !enough(found)) timer = setTimeout(again, pollMs);
    }
    function again() {
      if (document.hidden) timer = setTimeout(again, pollMs);
      else load();
    }
    load();
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [about, attempt]);

  return {
    data,
    /** Couldn't load, and there is nothing older to show. */
    failed: failed && data === undefined,
    again: () => {
      setFailed(false);
      setAttempt((n) => n + 1);
    },
  };
}
