import { useEffect, useEffectEvent, useRef, useState } from "react";
import { supabase } from "../../../../lib/supabase";
import { pageSize } from "../bot/knows/list";

const pollMs = 3000;
/** So long after the last touch the list may move by itself. */
const calmMs = 2000;
/** A tap so soon after the list moved was meant for what stood there before. */
const movedMs = 500;
const patience = () => AbortSignal.timeout(20_000);

/** How many there are, and when somebody last sent the form. One of them changes with everything the list shows. */
async function newest(botId: string) {
  const { data, count, error } = await supabase()
    .from("leads")
    .select("consent_at", { count: "exact" })
    .eq("bot_id", botId)
    .order("consent_at", { ascending: false })
    .limit(1)
    .abortSignal(patience());
  if (error) throw error;
  return `${count} ${data[0]?.consent_at}`;
}

/** `mark` is from before the list, so what changes in between is found by the next check. */
async function read(botId: string, from: number, mark: string) {
  const { data, count, status, error } = await supabase()
    .from("leads")
    .select("id, conversation_id, name, phone, email, created_at", { count: "exact" })
    .eq("bot_id", botId)
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, from + pageSize - 1)
    .abortSignal(patience());
  // 416: past the end
  if (from > 0 && (status === 416 || data?.length === 0)) return;
  if (error) throw error;
  return { from, rows: data, total: count ?? 0, mark };
}
type List = NonNullable<Awaited<ReturnType<typeof read>>>;
export type Lead = List["rows"][number];

/** When the owner last touched the screen or a key. A finger that is still down counts as now. As in Chats. */
function useTouched() {
  const touched = useRef(0);
  useEffect(() => {
    const events = [
      "pointerdown",
      "pointermove",
      "pointerup",
      "pointercancel",
      "keydown",
      "wheel",
      "scroll",
    ];
    const touch = ({ type }: Event) => {
      touched.current = type === "pointerdown" ? Number.POSITIVE_INFINITY : Date.now();
    };
    for (const name of events) addEventListener(name, touch, { passive: true });
    return () => {
      for (const name of events) removeEventListener(name, touch);
    };
  }, []);
  return touched;
}

/** Asks every 3 seconds. While nobody looks at the tab it waits, and when asking fails, it goes on. As in Chats. */
function usePoll<Found>(
  about: string,
  ask: () => Promise<Found | undefined>,
  got: (found: Found) => void,
) {
  const askNow = useEffectEvent(ask);
  const gotNow = useEffectEvent(got);
  // biome-ignore lint/correctness/useExhaustiveDependencies: another `about` starts over
  useEffect(() => {
    let stale = false;
    let timer = setTimeout(look, pollMs);
    async function look() {
      if (!document.hidden) {
        const found = await askNow().catch(() => undefined);
        if (stale) return;
        if (found !== undefined) gotNow(found);
      }
      timer = setTimeout(look, pollMs);
    }
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [about]);
}

/**
 * One part of the enquiries, for ListView. What is new goes in by itself only while the owner sees the top of the
 * list (`top` gives its place) and touches nothing. Otherwise it waits: a tap must never call the wrong person.
 */
export function useEnquiries(botId: string, top: () => number | undefined) {
  const [list, setList] = useState<List>();
  const [failed, setFailed] = useState(false);
  const [from, setFrom] = useState(0);
  const [attempt, setAttempt] = useState(0);
  /** Newer than what shows, while the owner is busy with the list. */
  const [kept, setWaiting] = useState<List>();
  const waiting = kept?.from === from ? kept : undefined;
  const touched = useTouched();
  const moved = useRef(0);

  function show(found: List | undefined) {
    if (!found) return setFrom(from - pageSize); // this part is gone
    setList(found);
    setFailed(false);
    setWaiting(undefined);
    moved.current = Date.now();
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: show is new each time, and a new attempt loads again
  useEffect(() => {
    let stale = false;
    newest(botId)
      .then((mark) => read(botId, from, mark))
      .then(
        (found) => {
          if (!stale) show(found);
        },
        () => {
          if (!stale) setFailed(true);
        },
      );
    return () => {
      stale = true;
    };
  }, [botId, from, attempt]);

  const isCalm = () => (top() ?? 0) >= 0 && Date.now() - touched.current > calmMs;
  usePoll(
    `${from} ${attempt}`,
    async () => {
      if (!list && !failed) return; // the first time is still going on
      const mark = await newest(botId);
      // After a failure always: what shows can be old, or another part.
      if (!failed && mark === (waiting ?? list)?.mark) return waiting && { found: waiting };
      return { found: await read(botId, from, mark) };
    },
    ({ found }) => {
      if (!found || !list || list.total === 0 || isCalm()) show(found);
      else if (found.from === list.from) setWaiting(found);
    },
  );

  const more = waiting && list ? waiting.total - list.total : 0;
  return {
    list,
    failed,
    from,
    setFrom,
    reload: () => {
      setFailed(false);
      setAttempt((n) => n + 1);
    },
    /** The words for the button that shows what is waiting. */
    news:
      waiting &&
      (more > 0 ? `${more} new ${more === 1 ? "enquiry" : "enquiries"}` : "Show what changed"),
    /** New ones are on the first part. */
    showNews: () => (from > 0 && more > 0 ? setFrom(0) : waiting && show(waiting)),
    justMoved: () => Date.now() - moved.current <= movedMs,
  };
}
