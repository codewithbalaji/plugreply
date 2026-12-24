"use client";

import type { ChatCursor, ChatFilter, ListedChat } from "@plugreply/db/functions";
import {
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useContext,
  useEffect,
  useEffectEvent,
  useState,
} from "react";

export type List = {
  chats: ListedChat[];
  older: ChatCursor | null;
  /** The time of the bot's newest chat, in any filter, when this was loaded. */
  seen: string;
};
type Kept = {
  filter: ChatFilter;
  /** What stands in the search box, and what the list was searched for. */
  typed: string;
  search: string;
  /** Not there yet, or it couldn't load. */
  list?: List;
  /** How far down the owner was. */
  y: number;
  /** The owner has just deleted a chat. */
  deleted: boolean;
};
const start: Kept = { filter: "all", typed: "", search: "", y: 0, deleted: false };
const KeptContext = createContext<[Kept, Dispatch<SetStateAction<Kept>>]>([start, () => {}]);

/** Around the list and one chat, so that the way back leads to the same place in the same list. */
export function KeepList({ children }: { children: ReactNode }) {
  return <KeptContext value={useState(start)}>{children}</KeptContext>;
}
export const useKept = () => useContext(KeptContext);

export const pollMs = 3000;

/**
 * Asks every 3 seconds, and gives what it found to `got`, unless that is nothing. While nobody looks at the tab it
 * waits. When asking fails, it goes on. With another `about`, an answer that is still on its way doesn't count.
 */
export function usePoll<Found>(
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

/** 10:42 am, with the day when it wasn't today, and the year when it wasn't this one. */
export function Time({ at }: { at: string }) {
  const date = new Date(at);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  return (
    <time dateTime={at}>
      {date.toLocaleString("en-IN", {
        ...(!isToday && { day: "numeric", month: "short" }),
        ...(date.getFullYear() !== now.getFullYear() && { year: "numeric" }),
        hour: "numeric",
        minute: "2-digit",
      })}
    </time>
  );
}
