"use client";

import { type ChatCursor, type ChatFilter, listChats } from "@bellreply/db/functions";
import { Badge } from "@bellreply/ui/badge";
import { Button, buttonClass } from "@bellreply/ui/button";
import { Card } from "@bellreply/ui/card";
import { EmptyState } from "@bellreply/ui/empty-state";
import { TextInput } from "@bellreply/ui/text-input";
import { MessageCircle, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useLive } from "../../../../components/Live";
import { useOwner } from "../../../../components/Owner";
import { supabase } from "../../../../lib/supabase";
import { type List, Time, useKept, usePoll } from "./kept";

const filters: { id: ChatFilter; name: string }[] = [
  { id: "all", name: "All" },
  { id: "lead", name: "With an enquiry" },
  { id: "unanswered", name: "Couldn't answer" },
];
/** The owner stopped typing. */
const typedMs = 400;
/** So long after the last touch the list may move by itself. */
const calmMs = 2000;
/** A tap so soon after the list moved was meant for what stood there before. */
const movedMs = 500;

/** The time of the newest chat, "" when there is none. */
async function newest(botId: string, signal: AbortSignal) {
  const { data, error } = await supabase()
    .from("conversations")
    .select("last_message_at")
    .eq("bot_id", botId)
    .eq("is_preview", false)
    .order("last_message_at", { ascending: false })
    .limit(1)
    .abortSignal(signal);
  if (error) throw error;
  return data[0]?.last_message_at ?? "";
}

/** What is new on top: how many chats the owner hasn't seen, and if anything there moved. */
function newsIn(found: List, old: List) {
  const times = new Map(old.chats.map((chat) => [chat.id, chat.lastMessageAt]));
  const known = found.chats.findIndex((chat) => times.get(chat.id) === chat.lastMessageAt);
  const top = known < 0 ? found.chats : found.chats.slice(0, known);
  return {
    chats: top.filter((chat) => !times.has(chat.id)).length,
    any: top.length > 0,
    moves: found.chats.some((chat, i) => old.chats[i]?.id !== chat.id),
  };
}
type News = ReturnType<typeof newsIn>;
const inWords = ({ chats }: News) =>
  chats === 0 ? "New messages" : `${chats} new ${chats === 1 ? "chat" : "chats"}`;

/** The newest 30 again, and below them the older ones that the owner had loaded, unless there is a gap between. */
function merge(found: List, old: List): List {
  const last = found.chats.at(-1);
  if (!found.older || !last) return found;
  const at = old.chats.findIndex(
    (chat) => chat.id === last.id && chat.lastMessageAt === last.lastMessageAt,
  );
  const again = new Set(found.chats.map(({ id }) => id));
  const below = at < 0 ? [] : old.chats.slice(at + 1).filter(({ id }) => !again.has(id));
  if (below.length === 0) return found;
  return { ...found, chats: [...found.chats, ...below], older: old.older };
}

/** When the owner last touched the screen or a key. A finger that is still down counts as now. */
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

/** Once the bot is on the website there is nothing left to do but wait. */
function NoChats() {
  const { data: live, failed } = useLive();
  const isLive = !!live?.seenAt;
  return (
    <EmptyState
      icon={<MessageCircle size={32} aria-hidden />}
      title="No chats yet"
      action={
        (failed || (live && !isLive)) && (
          <Link href="/app/bot/install" className={buttonClass()}>
            Add to your website
          </Link>
        )
      }
    >
      {isLive
        ? "Your bot is on your website. When a visitor asks something, you see it here."
        : "Chats with your visitors will show here."}
    </EmptyState>
  );
}

export default function Chats() {
  const botId = useOwner().bot?.id ?? "";
  const [{ filter, typed, search, list, y, deleted }, setKept] = useKept();
  const [failed, setFailed] = useState(false);
  /** Newer than what shows, while the owner is busy with the list. */
  const [waiting, setWaiting] = useState<{ found: List; news: News }>();
  const [older, setOlder] = useState<"busy" | "failed">();
  /** For a screen reader. The number makes the same words count as new ones. */
  const [said, setSaid] = useState({ words: "", times: 0 });
  const say = (words: string) => setSaid(({ times }) => ({ words, times: times + 1 }));
  const rows = useRef<HTMLUListElement>(null);
  const touched = useTouched();
  const moved = useRef(0);
  const changes = useRef(0);
  const deletedNote = useRef<HTMLParagraphElement>(null);

  const load = (signal: AbortSignal, after?: ChatCursor) =>
    listChats(supabase(), { botId, filter, search, after }, signal);

  /** Another filter or search: a new list. */
  function change(to: { filter?: ChatFilter; typed?: string; search?: string }) {
    changes.current += 1;
    setKept((kept) => ({ ...kept, ...to, list: undefined, deleted: false }));
    setFailed(false);
    setWaiting(undefined);
    setOlder(undefined);
    say("");
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: change is new each time, and doesn't count
  useEffect(() => {
    if (typed.trim() === search) return;
    const timer = setTimeout(() => change({ search: typed.trim() }), typedMs);
    return () => clearTimeout(timer);
  }, [typed, search]);

  const isLoaded = !!list;
  // biome-ignore lint/correctness/useExhaustiveDependencies: load and say are new each time, and don't count
  useEffect(() => {
    if (isLoaded || failed) return;
    let stale = false;
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 20_000);
    async function first() {
      // Before the list, so that a chat that comes in between is new.
      const seen = await newest(botId, stop.signal);
      stop.signal.throwIfAborted();
      return { ...(await load(stop.signal)), seen };
    }
    first().then(
      (found) => {
        if (stale) return;
        const { length } = found.chats;
        setKept((kept) => ({ ...kept, list: found }));
        if (filter === "all" && !search) return;
        const many = found.older ? `More than ${length}` : length;
        say(`${length === 0 ? "No" : many} ${length === 1 ? "chat" : "chats"} found`);
      },
      () => {
        if (!stale) setFailed(true);
      },
    );
    return () => {
      stale = true;
      clearTimeout(timer);
      stop.abort();
    };
  }, [botId, filter, search, isLoaded, failed]);

  // Back from a chat: to where the owner was. After deleting it: to the words that say so.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the screen opens
  useEffect(() => {
    if (deleted) {
      scrollTo(0, 0);
      deletedNote.current?.focus({ preventScroll: true });
    } else if (list) scrollTo(0, y);
  }, []);

  function show({ found, news }: { found: List; news: News }) {
    setKept((kept) => ({ ...kept, list: kept.list && merge(found, kept.list) }));
    setWaiting(undefined);
    if (news.moves) moved.current = Date.now();
  }
  /** Nothing the owner looks at or is about to tap would move. */
  const isCalm = () =>
    !rows.current ||
    (rows.current.getBoundingClientRect().top >= 0 && Date.now() - touched.current > calmMs);

  usePoll(
    `${filter} ${search}`,
    async () => {
      if (!list) return;
      const seen = await newest(botId, AbortSignal.timeout(20_000));
      if (seen === (waiting?.found ?? list).seen) return waiting?.found;
      return { ...(await load(AbortSignal.timeout(20_000))), seen };
    },
    (found) => {
      if (!list) return;
      const news = newsIn(found, list);
      if (news.chats && found !== waiting?.found) say(inWords(news));
      if (!news.moves || isCalm()) show({ found, news });
      else setWaiting({ found, news });
    },
  );

  async function showOlder() {
    const after = list?.older;
    if (!after) return;
    const change = changes.current;
    setOlder("busy");
    try {
      const found = await load(AbortSignal.timeout(20_000), after);
      if (change !== changes.current) return; // another filter or search by now
      const shown = rows.current?.children.length ?? 0;
      // At once, because the first of them gets the focus: the button may be gone.
      flushSync(() => {
        setOlder(undefined);
        setKept((kept) => {
          const end = kept.list?.older;
          if (!kept.list || end?.id !== after.id || end.lastMessageAt !== after.lastMessageAt) {
            return kept; // so many new ones came that the list starts over
          }
          const known = new Set(kept.list.chats.map(({ id }) => id));
          const more = found.chats.filter(({ id }) => !known.has(id));
          const chats = [...kept.list.chats, ...more];
          return { ...kept, list: { ...kept.list, chats, older: found.older } };
        });
      });
      rows.current?.children[shown]?.querySelector("a")?.focus({ preventScroll: true });
    } catch {
      if (change === changes.current) setOlder("failed");
    }
  }

  const isAll = filter === "all" && !search;
  return (
    <>
      <h1 className="font-heading text-h1">Chats</h1>
      <p role="status" className="sr-only">
        <span key={said.times}>{said.words}</span>
      </p>
      {deleted && (
        <p ref={deletedNote} tabIndex={-1} className="outline-none">
          The chat is deleted.
        </p>
      )}
      {!(isAll && list?.chats.length === 0) && (
        <div className="flex max-w-2xl flex-col gap-3">
          <TextInput
            label="Search your chats"
            placeholder="For example: delivery"
            type="search"
            autoComplete="off"
            maxLength={100} // the search reads no more
            value={typed}
            onChange={(event) => setKept((kept) => ({ ...kept, typed: event.target.value }))}
          />
          <fieldset className="flex flex-wrap gap-2">
            <legend className="sr-only">Which chats to show</legend>
            {filters.map(({ id, name }) => (
              <label
                key={id}
                className="flex min-h-12 cursor-pointer items-center rounded-full border-[1.5px] border-border-strong bg-surface px-4 text-label has-checked:border-action-text has-checked:bg-brand-tint has-checked:text-brand-tint-ink has-focus-visible:shadow-focus"
              >
                <input
                  type="radio"
                  name="filter"
                  className="sr-only"
                  checked={filter === id}
                  onChange={() => change({ filter: id })}
                />
                {name}
              </label>
            ))}
          </fieldset>
        </div>
      )}
      {failed && (
        <Card className="flex flex-col items-start gap-4">
          <p role="alert">We couldn't load your chats. Check your internet and try again.</p>
          <Button onClick={() => setFailed(false)}>Try again</Button>
        </Card>
      )}
      {!list && !failed && (
        <p role="status" className="text-ink-muted">
          One moment…
        </p>
      )}
      {list?.chats.length === 0 && (
        <Card>
          {isAll ? (
            <NoChats />
          ) : (
            <EmptyState
              icon={<Search size={32} aria-hidden />}
              title="No chats found"
              action={
                <Button onClick={() => change({ filter: "all", typed: "", search: "" })}>
                  Show all chats
                </Button>
              }
            >
              {search ? "Try another word, or only its beginning." : "There are none of these yet."}
            </EmptyState>
          )}
        </Card>
      )}
      {list && list.chats.length > 0 && (
        <div className="relative -mt-3">
          <p className="absolute top-0 flex h-12 items-center text-small text-ink-muted">
            Newest first
          </p>
          {/* Over the list, so that it moves nothing when it comes. */}
          <div className="pointer-events-none sticky top-2 z-10 flex h-12 justify-center">
            {waiting?.news.any && (
              <Button
                className="pointer-events-auto rounded-full shadow-md"
                onClick={() => {
                  show(waiting);
                  rows.current?.focus({ preventScroll: true }); // this button goes
                  scrollTo(0, 0);
                }}
              >
                {inWords(waiting.news)}
              </Button>
            )}
          </div>
          <ul
            ref={rows}
            tabIndex={-1}
            aria-label="Chats"
            data-owner-words
            className="flex flex-col gap-3 outline-none"
            onClickCapture={(event) => {
              if (event.detail === 0 || Date.now() - moved.current > movedMs) return; // 0: a key
              event.preventDefault();
              event.stopPropagation();
            }}
          >
            {list.chats.map((chat) => (
              <li key={chat.id}>
                <Link
                  href={`/app/chats/one?id=${chat.id}`}
                  prefetch={false} // each address would ask our server for the same page
                  onClick={() => {
                    const y = scrollY; // now: the next screen starts at its top
                    setKept((kept) => ({ ...kept, y, deleted: false }));
                  }}
                  className="flex min-h-12 flex-col gap-2 rounded-lg border border-border bg-surface p-4 outline-none hover:border-border-strong focus-visible:shadow-focus"
                >
                  <span className="line-clamp-2 font-semibold wrap-anywhere">
                    {chat.firstQuestion ?? "No question, only their details"}
                  </span>
                  <span className="flex flex-wrap items-center gap-2 text-small text-ink-muted">
                    <Time at={chat.lastMessageAt} />
                    {chat.hasLead && <Badge tone="success">Enquiry</Badge>}
                    {chat.unansweredCount > 0 && <Badge tone="error">Couldn't answer</Badge>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {list?.older && (
        <div className="flex flex-col items-center gap-3">
          {older === "failed" && (
            <p role="alert">We couldn't load older chats. Check your internet and try again.</p>
          )}
          <Button variant="secondary" disabled={older === "busy"} onClick={showOlder}>
            {older === "busy" ? "One moment…" : "Show older chats"}
          </Button>
        </div>
      )}
    </>
  );
}
