import { Badge } from "@plugreply/ui/badge";
import { Button } from "@plugreply/ui/button";
import { EmptyState } from "@plugreply/ui/empty-state";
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

const states: Record<string, { tone: "success" | "error" | "info" | "neutral"; words: string }> = {
  learned: { tone: "success", words: "Learned" },
  skipped: { tone: "neutral", words: "Skipped" },
  failed: { tone: "error", words: "Couldn't read" },
  pending: { tone: "info", words: "Waiting" },
};

/** `onlyNotes`: only the pages where we left something out. */
async function read(botId: string, from: number, onlyNotes: boolean) {
  const db = supabase();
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
      .range(from, from + pageSize - 1),
    // The plan counts the pages of all the owner's bots. Row-level security keeps it to theirs.
    db
      .from("sources")
      .select("id", { count: "exact", head: true })
      .eq("type", "page")
      .eq("status", "learned"),
    db.from("accounts").select("plans(max_pages)").single(),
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
  showNotes: boolean;
  addAnswer: () => void;
  remove: () => void;
}) {
  const { page } = props;
  const state = states[page.status];
  const reason = pageWords(page.status_reason);
  const name = page.title || page.url || "";
  // The owner knows what is on it, so they can tell the bot.
  const closed = page.status === "failed" || page.status_reason === "blocked";
  return (
    <li className="flex items-start gap-3 rounded-lg border border-border bg-surface p-4">
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
        <div className="w-full">
          <p className="font-semibold break-words">{name}</p>
          {page.title && <p className="text-small break-all text-ink-muted">{page.url}</p>}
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
