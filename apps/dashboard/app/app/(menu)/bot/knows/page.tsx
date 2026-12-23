"use client";

import { Badge } from "@plugreply/ui/badge";
import { Button } from "@plugreply/ui/button";
import { Card } from "@plugreply/ui/card";
import { EmptyState } from "@plugreply/ui/empty-state";
import { Modal } from "@plugreply/ui/modal";
import { FileText, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { LearningCard, useLearning } from "../../../../../components/Learning";
import { useOwner } from "../../../../../components/Owner";
import { pageWords } from "../../../../../lib/learning-words";
import { send } from "../../../../../lib/send";
import { supabase } from "../../../../../lib/supabase";

const pageSize = 50;
const states: Record<string, { tone: "success" | "error" | "info" | "neutral"; words: string }> = {
  learned: { tone: "success", words: "Learned" },
  skipped: { tone: "neutral", words: "Skipped" },
  failed: { tone: "error", words: "Couldn't read" },
  pending: { tone: "info", words: "Waiting" },
};

async function read(botId: string, from: number) {
  const db = supabase();
  const [pages, learned, account] = await Promise.all([
    db
      .from("sources")
      .select("id, title, url, status, status_reason", { count: "exact" })
      .eq("bot_id", botId)
      .eq("type", "page")
      .or("status_reason.is.null,status_reason.neq.removed")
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
  ]);
  // Pages were removed meanwhile, so this place in the list is gone (416: past the end).
  if (from > 0 && (pages.status === 416 || pages.data?.length === 0)) return;
  if (pages.error || learned.error || account.error) throw new Error("Couldn't load");
  return {
    from,
    pages: pages.data,
    total: pages.count ?? 0,
    learned: learned.count ?? 0,
    max: account.data.plans.max_pages,
  };
}
type List = NonNullable<Awaited<ReturnType<typeof read>>>;
type Page = List["pages"][number];

export default function Knows() {
  const { bot } = useOwner();
  const botId = bot?.id ?? "";
  const learning = useLearning();
  const [list, setList] = useState<List>();
  const [failed, setFailed] = useState(false);
  const [from, setFrom] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [removing, setRemoving] = useState<{ page: Page; error?: string }>();
  const [busy, setBusy] = useState(false);

  const { job, known } = learning;
  const step = job && [job.status, job.done, job.skipped, job.failed, known].join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: each step of a run loads the list again
  useEffect(() => {
    let stale = false;
    read(botId, from).then(
      (found) => {
        if (stale) return;
        if (!found) return setFrom(Math.max(0, from - pageSize));
        setList(found);
        setFailed(false);
      },
      () => {
        if (!stale) setFailed(true);
      },
    );
    return () => {
      stale = true;
    };
  }, [botId, from, attempt, step]);

  async function remove(page: Page) {
    setBusy(true);
    const problem = await send("DELETE", `/api/sources/${page.id}`);
    setBusy(false);
    setRemoving(problem ? { page, error: problem } : undefined);
    if (problem) return;
    setAttempt((n) => n + 1);
    learning.refresh();
  }

  // Once the page is being removed, it's too late to keep it. The box stays until we know how it went.
  const keep = () => {
    if (!busy) setRemoving(undefined);
  };

  return (
    <>
      <h1 className="font-heading text-h1">What it knows</h1>
      <LearningCard learning={learning} />
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-heading text-h2">Pages</h2>
          {list && (
            <p className="text-small text-ink-muted">
              {list.learned} of the {list.max} pages in your plan
            </p>
          )}
        </div>
        {failed && (
          <Card className="flex flex-col items-start gap-4">
            <p role="alert">We couldn't load your pages. Check your internet and try again.</p>
            <Button onClick={() => setAttempt((n) => n + 1)}>Try again</Button>
          </Card>
        )}
        {!list && !failed && (
          <p role="status" className="text-ink-muted">
            One moment…
          </p>
        )}
        {list?.total === 0 && (
          <EmptyState icon={<FileText size={32} aria-hidden />} title="No pages yet">
            The pages of your website will show here.
          </EmptyState>
        )}
        {list && list.total > 0 && (
          <ul className="flex flex-col gap-3">
            {list.pages.map((page) => (
              <PageRow key={page.id} page={page} remove={() => setRemoving({ page })} />
            ))}
          </ul>
        )}
        {list && list.total > pageSize && (
          <nav aria-label="Pages" className="flex items-center justify-between gap-3">
            <Button
              variant="secondary"
              disabled={from === 0}
              onClick={() => setFrom(from - pageSize)}
            >
              Back
            </Button>
            <p className="text-small text-ink-muted">
              {list.from + 1} to {list.from + list.pages.length} of {list.total}
            </p>
            <Button
              variant="secondary"
              disabled={from + pageSize >= list.total}
              onClick={() => setFrom(from + pageSize)}
            >
              Next
            </Button>
          </nav>
        )}
      </section>
      {removing && (
        <Modal
          title="Remove this page?"
          onClose={keep}
          actions={
            <>
              <Button variant="secondary" disabled={busy} onClick={keep}>
                Keep it
              </Button>
              <Button disabled={busy} onClick={() => remove(removing.page)}>
                {busy ? "Removing…" : "Remove page"}
              </Button>
            </>
          }
        >
          <p>
            Your bot will forget “{removing.page.title || removing.page.url}”. It won't come back
            when your bot learns again.
          </p>
          {removing.error && (
            <p role="alert" className="mt-3 text-small font-semibold text-error">
              {removing.error}
            </p>
          )}
        </Modal>
      )}
    </>
  );
}

function PageRow({ page, remove }: { page: Page; remove: () => void }) {
  const state = states[page.status];
  const reason = pageWords(page.status_reason);
  const name = page.title || page.url || "";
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
      </div>
      <Button variant="ghost" className="px-3" aria-label={`Remove ${name}`} onClick={remove}>
        <Trash2 size={20} aria-hidden />
      </Button>
    </li>
  );
}
