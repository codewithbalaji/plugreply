import { Badge } from "@bellreply/ui/badge";
import { Button } from "@bellreply/ui/button";
import { EmptyState } from "@bellreply/ui/empty-state";
import { FileText, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { Learning } from "../../../../../components/Learning";
import { useOwner } from "../../../../../components/Owner";
import { inPlan } from "../../../../../components/PlanNotice";
import { pageWords } from "../../../../../lib/learning-words";
import { supabase } from "../../../../../lib/supabase";
import { LeftOutBox, LeftOutNotes, withNotes } from "./LeftOut";
import { ListView, pageSize, useList } from "./list";
import { RemoveBox } from "./RemoveBox";

/** Nothing for a learned page: only what the owner may have to look at has a label. */
const states: Record<string, { tone: "error" | "info" | "neutral"; words: string }> = {
  skipped: { tone: "neutral", words: "Skipped" },
  failed: { tone: "error", words: "Couldn't read" },
  pending: { tone: "info", words: "Waiting" },
};

/** `onlyNotes`: only the pages where we left something out. */
async function read(botId: string, from: number, onlyNotes: boolean) {
  const db = supabase();
  const signal = AbortSignal.timeout(20_000);
  const listed = db
    .from("sources")
    .select("id, title, url, status, status_reason, left_out", { count: "exact" })
    .eq("bot_id", botId)
    .eq("type", "page")
    .or("status_reason.is.null,status_reason.neq.removed");
  const [pages, learned, account, notes] = await Promise.all([
    (onlyNotes ? listed.not("left_out", "eq", "{}") : listed)
      .order("priority", { ascending: false })
      .order("id")
      .range(from, from + pageSize - 1)
      .abortSignal(signal),
    // The plan counts the pages of all the owner's bots. Row-level security keeps it to theirs.
    db
      .from("sources")
      .select("id", { count: "exact", head: true })
      .eq("type", "page")
      .eq("status", "learned")
      .abortSignal(signal),
    db.from("accounts").select("plans(max_pages)").abortSignal(signal).single(),
    withNotes(botId, "page"),
  ]);
  // 416: past the end
  if (from > 0 && (pages.status === 416 || pages.data?.length === 0)) return;
  if (pages.error || learned.error || account.error || notes.error)
    throw new Error("Couldn't load");
  return {
    from,
    rows: pages.data,
    total: pages.count ?? 0,
    learned: learned.count ?? 0,
    max: account.data.plans.max_pages,
    notes: notes.data,
  };
}
type Page = NonNullable<Awaited<ReturnType<typeof read>>>["rows"][number];

const between = /\s+[|–—·•:»-]\s+/;

/**
 * What to call each page. Most websites put their own name on every title, in front or at the end: "Shipping | Kaveri
 * Crafts". It goes when it is the business's name, or when more than half of these pages have it (3 or more).
 */
export function shortNames(pages: Pick<Page, "id" | "title" | "url">[], business = "") {
  const parts = pages.map(({ title }) => title?.trim().split(between) ?? []);
  const often = new Map<string, number>();
  for (const all of parts) {
    for (const end of new Set([all[0], all.at(-1)])) {
      if (end) often.set(end, (often.get(end) ?? 0) + 1);
    }
  }
  const isOwn = (part = "") =>
    part.toLowerCase() === business.toLowerCase() ||
    ((often.get(part) ?? 0) >= 3 && (often.get(part) ?? 0) > pages.length / 2);
  return new Map(
    pages.map(({ id, title, url }, i) => {
      const [first, last] = [parts[i]?.[0], parts[i]?.at(-1)];
      const all = title?.trim() ?? "";
      let name = all;
      if ((parts[i]?.length ?? 0) > 1) {
        if (last && isOwn(last)) name = all.slice(0, -last.length).replace(/\s+\S\s+$/, "");
        else if (first && isOwn(first)) name = all.slice(first.length).replace(/^\s+\S\s+/, "");
      }
      return [id, name || shortAddress(url)];
    }),
  );
}

/** "/pages/shipping", and "a.in" for the first page. */
export function shortAddress(url: string | null): string {
  try {
    const { hostname, pathname, search } = new URL(url ?? "");
    if (pathname === "/" && !search) return hostname.replace(/^www\./, "");
    return decodeURI(pathname + search); // Hindi and Tamil words
  } catch {
    return url ?? "";
  }
}

/** The pages of the website, with what happened to each. */
export function Pages({ learning, addAnswer }: { learning: Learning; addAnswer: () => void }) {
  const { bot } = useOwner();
  const botId = bot?.id ?? "";
  const { job, known } = learning;
  // Each step of a run loads the list again.
  const again = job && [job.status, job.done, job.skipped, job.failed, known].join();
  const [showing, setShowing] = useState(false);
  const pages = useList((from) => read(botId, from, showing), { again: `${showing} ${again}` });
  const [removing, setRemoving] = useState<Page>();
  const { list } = pages;
  const names = shortNames(list?.rows ?? [], bot?.store_name);
  const show = (only: boolean) => {
    setShowing(only);
    pages.setFrom(0);
  };
  // The last note is gone: learned again, or removed.
  const isOver = showing && list?.notes.length === 0;
  useEffect(() => {
    if (isOver) setShowing(false);
  }, [isOver]);

  return (
    <section className="flex flex-col gap-3">
      {list && (
        <p className="text-small text-ink-muted">{inPlan(list.learned, list.max, "pages")}</p>
      )}
      {list && list.notes.length > 0 && (
        <LeftOutBox
          botId={botId}
          what="page"
          rows={list.notes}
          showing={showing}
          setShowing={show}
        />
      )}
      <ListView
        of={pages}
        what="pages"
        empty={
          <EmptyState icon={<FileText size={32} aria-hidden />} title="No pages yet">
            The pages of your website will show here.
          </EmptyState>
        }
      >
        {list?.rows.map((page) => (
          <PageRow
            key={page.id}
            page={page}
            name={names.get(page.id) ?? ""}
            showNotes={showing}
            addAnswer={addAnswer}
            remove={() => setRemoving(page)}
          />
        ))}
      </ListView>
      {removing && (
        <RemoveBox
          what="page"
          sourceId={removing.id}
          name={removing.title || removing.url || ""}
          note="It won't come back when your bot learns again."
          close={(changed) => {
            setRemoving(undefined);
            if (!changed) return;
            pages.reload();
            learning.refresh();
          }}
        />
      )}
    </section>
  );
}

function PageRow(props: {
  page: Page;
  name: string;
  showNotes: boolean;
  addAnswer: () => void;
  remove: () => void;
}) {
  const { page, name } = props;
  const state = states[page.status];
  const reason = pageWords(page.status_reason);
  // The owner knows what is on it, so they can tell the bot.
  const closed = page.status === "failed" || page.status_reason === "blocked";
  return (
    // The rows touch, so that 40 pages are one short list and not 40 cards.
    <li className="-mt-3 flex items-start gap-2 border-x border-b border-border bg-surface py-1 pr-1 pl-4 first:mt-0 first:rounded-t-lg first:border-t last:rounded-b-lg">
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2 py-1">
        <div className="w-full">
          <p className="font-semibold wrap-anywhere">{name}</p>
          {page.title && (
            <p className="truncate text-small text-ink-muted">{shortAddress(page.url)}</p>
          )}
        </div>
        {state && <Badge tone={state.tone}>{state.words}</Badge>}
        {reason && (
          <p className="text-small text-ink-muted">
            {page.status === "learned" ? "Not updated last time. " : ""}
            {reason}
          </p>
        )}
        {props.showNotes && page.left_out.length > 0 && (
          <LeftOutNotes what="page" notes={page.left_out} name={name} addAnswer={props.addAnswer} />
        )}
        {closed && (
          <Button
            variant="secondary"
            aria-label={`Add an answer for ${name}`}
            onClick={props.addAnswer}
          >
            Add an answer
          </Button>
        )}
      </div>
      <Button variant="ghost" className="px-3" aria-label={`Remove ${name}`} onClick={props.remove}>
        <Trash2 size={20} aria-hidden />
      </Button>
    </li>
  );
}
