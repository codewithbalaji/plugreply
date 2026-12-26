"use client";

import { mayUseWords } from "@bellreply/shared/schemas/bots";
import { noButton } from "@bellreply/shared/website";
import { Button, buttonClass } from "@bellreply/ui/button";
import { Card } from "@bellreply/ui/card";
import { Progress } from "@bellreply/ui/progress";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { runWords } from "../lib/learning-words";
import { send } from "../lib/send";
import { supabase } from "../lib/supabase";
import { useOwner } from "./Owner";
import { SeePlans } from "./PlanNotice";
import { MayUse, WebsiteForm } from "./WebsiteForm";

const pollMs = 3000;
// The same as in create_job, which then lets a new run start.
// shortcut: trusts the phone's clock, let the database decide if owners see "stopped early" too soon
const deadMs = 15 * 60_000;
// After a website refused us, create_job lets it rest this long.
const restMs = 60 * 60_000;

const count = (n: number) => (n === 1 ? "1 page" : `${n} pages`);
/** "4:30 pm", in the phone's own time. */
const clock = (time: number) =>
  new Date(time).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

/** The bot's newest run and how many pages it knows. Asks again every 3 seconds while a run is going. */
export function useLearning() {
  const { bot, reload } = useOwner();
  const botId = bot?.id ?? "";
  const [data, setData] = useState<Awaited<ReturnType<typeof read>>>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new attempt loads again
  useEffect(() => {
    let stale = false;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      const found = await read(botId).catch(() => undefined);
      if (stale) return;
      if (found) setData(found);
      setFailed(!found);
      // Without internet for a moment, it keeps asking.
      if (!found || found.running) timer = setTimeout(load, pollMs);
      else if (found.restsUntil) timer = setTimeout(load, found.restsUntil - Date.now()); // Try again comes back
    }
    load();
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [botId, attempt]);

  // The run gives the bot its business's name, so the rest of the screen needs it too.
  const running = data?.running;
  const wasRunning = useRef(running);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when a run ends
  useEffect(() => {
    if (wasRunning.current && !running) reload();
    wasRunning.current = running;
  }, [running]);

  const refresh = () => {
    setFailed(false);
    setAttempt((n) => n + 1);
  };
  return {
    ...data,
    /** Couldn't load, and there is nothing older to show. */
    failed: failed && !data,
    refresh,
    /**
     * Learns again, at another address when there is one. `mayUse`: the owner just ticked the box.
     * Gives back what went wrong.
     */
    start: async (website?: string, mayUse?: true) => {
      const address = mayUse && !website ? bot?.website_url : undefined; // what the box stood beside
      const error = await send("POST", `/api/bots/${botId}/learn`, { website, mayUse, address });
      if (mayUse) reload(); // the address and the tick can be saved even when the run is refused
      refresh();
      return error;
    },
  };
}
export type Learning = ReturnType<typeof useLearning>;

async function read(botId: string) {
  const db = supabase();
  const signal = AbortSignal.timeout(20_000);
  const [jobs, pages] = await Promise.all([
    db
      .from("jobs")
      .select(
        "status, total, done, skipped, failed, left_out, error, error_detail, updated_at, paused_until, finished_at",
      )
      .eq("bot_id", botId)
      .order("created_at", { ascending: false })
      .limit(1)
      .abortSignal(signal),
    db
      .from("sources")
      .select("id", { count: "exact", head: true })
      .eq("bot_id", botId)
      .eq("type", "page")
      .eq("status", "learned")
      .abortSignal(signal),
  ]);
  if (jobs.error || pages.error) throw jobs.error ?? pages.error;
  let job = jobs.data[0];
  if (job?.status === "cancelled") job = undefined; // it was for the address before this one
  let running = job?.status === "queued" || job?.status === "running";
  if (job && running) {
    // A run that waits for the website is alive.
    const alive = Math.max(Date.parse(job.updated_at), Date.parse(job.paused_until ?? "") || 0);
    if (Date.now() - alive > deadMs) {
      job = { ...job, status: "failed", error: "timed_out" };
      running = false;
    }
  }
  const rested = job?.error === "refused" ? Date.parse(job.finished_at ?? "") + restMs : 0;
  return {
    job,
    running,
    known: pages.count ?? 0,
    /** Until then a new run is refused, because the website limits visits. */
    restsUntil: rested > Date.now() ? rested : undefined,
  };
}

/** False once we know that our chat button can't be put on this website. */
export const takesButton = ({ job }: Pick<Learning, "job">) =>
  !(job?.error && job.error in noButton);

/**
 * What the bot is learning, has learned, or couldn't. `action` is the button once it is done.
 * `addAnswer` opens the box on the screen that has it. The others lead there. `quiet`: the screen has a filled button
 * of its own.
 */
export function LearningCard({
  learning,
  action,
  addAnswer,
  quiet,
}: {
  learning: Learning;
  action?: ReactNode;
  addAnswer?: () => void;
  quiet?: boolean;
}) {
  const { bot } = useOwner();
  const inSetup = usePathname().startsWith("/app/setup/");
  const { job, running, known = 0, restsUntil, start } = learning;
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [changing, setChanging] = useState(false);
  // A bot from before we asked if we may read its website. It is asked once, at its next start.
  const asks = bot?.confirmed_url !== bot?.website_url;
  const [mayUse, setMayUse] = useState(false);
  const [pressed, setPressed] = useState(false);

  // A run started or ended, so what went wrong before it is over.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when that changes
  useEffect(() => {
    setError(undefined);
    setChanging(false);
  }, [running]);

  // The bot moved to another address: the form is done, and a tick was for the old one.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when that changes
  useEffect(() => {
    setChanging(false);
    setMayUse(false);
  }, [bot?.website_url]);

  async function begin(website?: string) {
    setBusy(true);
    const problem = await start(website, website || asks ? true : undefined);
    setError(problem);
    setBusy(false);
    if (!problem) setChanging(false);
    return problem;
  }

  if (learning.failed) {
    return (
      <Card className="flex flex-col items-start gap-4">
        <p role="alert">We couldn't load this. Check your internet and try again.</p>
        <Button onClick={learning.refresh}>Try again</Button>
      </Card>
    );
  }
  if (running === undefined) {
    return (
      <Card>
        <p role="status" className="text-ink-muted">
          One moment…
        </p>
      </Card>
    );
  }

  if (running && job) {
    const read = job.done + job.skipped + job.failed;
    const title = job.total
      ? `Reading your website: ${read} of ${count(job.total)}`
      : "Looking for the pages of your website";
    return (
      <Card className="flex flex-col gap-4">
        <h2 className="font-heading text-h3">{title}</h2>
        <Progress
          label="Reading your website"
          value={job.total ? read : undefined}
          max={job.total || undefined}
        />
        {job.paused_until && (
          <p>
            Your website asked us to slow down.{" "}
            {Date.parse(job.paused_until) > Date.now()
              ? `Next try at ${clock(Date.parse(job.paused_until))}.`
              : "We'll go on in a moment."}
          </p>
        )}
        <p className="text-ink-muted">You can close this page. We'll keep reading.</p>
      </Card>
    );
  }

  // The form shows its own.
  const problem = !changing && error && (
    <p role="alert" className="text-small font-semibold text-error">
      {error}
    </p>
  );
  const startButton = (words: string) => (
    <Button
      variant={quiet ? "secondary" : "primary"}
      onClick={() => (asks && !mayUse ? setPressed(true) : begin())}
      disabled={busy}
    >
      {busy ? "One moment…" : words}
    </Button>
  );
  /** Above the button that starts, for a bot that was never asked. */
  const question = asks && (
    <div className="w-full">
      <p className="break-words">Website: {bot?.website_url}</p>
      <MayUse
        ticked={mayUse}
        onTick={setMayUse}
        error={pressed && !mayUse ? mayUseWords.tick : undefined}
      />
    </div>
  );

  const other = job?.error === "other_site" ? (job.error_detail ?? undefined) : undefined;
  // Answers would be work for nothing where our chat button can't be put.
  const canAnswer = job && takesButton(learning);
  const nextSteps = (words: string) =>
    changing ? (
      <WebsiteForm start={other} save={begin} />
    ) : (
      <>
        {!restsUntil && question}
        <div className="flex flex-wrap gap-3">
          {!restsUntil && startButton(words)}
          {/* Pages of two websites must never mix, so only while it knows none. */}
          {known === 0 && (
            <Button variant="secondary" onClick={() => setChanging(true)}>
              Change the address
            </Button>
          )}
          {canAnswer &&
            (addAnswer ? (
              <Button variant="secondary" onClick={addAnswer}>
                Add an answer
              </Button>
            ) : (
              <Link
                href="/app/bot/knows#add-answer"
                className={buttonClass({ variant: "secondary" })}
              >
                Add an answer
              </Link>
            ))}
        </div>
      </>
    );

  if (!job) {
    return (
      <Card className="flex flex-col gap-4 break-words">
        <h2 className="font-heading text-h3">Learn your website</h2>
        <p>Your bot will read the pages of {bot?.website_url}.</p>
        {problem}
        {nextSteps("Start learning")}
      </Card>
    );
  }

  if (job.status !== "done") {
    const { title, help } = runWords(job.error);
    const refused = job.error === "refused";
    const halfway = refused && job.done > 0;
    return (
      <Card className="flex flex-col gap-4 break-words">
        <h2 className="font-heading text-h3">
          {halfway ? "Your website didn't let us finish" : title}
        </h2>
        <p>
          {other ? `${bot?.website_url} opens ${other}. ` : ""}
          {other && known > 0 ? "We can't move your bot to a new address yet." : help}
          {refused &&
            (restsUntil
              ? ` You can try again after ${clock(restsUntil)}.`
              : " You can try again now.")}
        </p>
        {known > 0 && (
          <p>
            {halfway
              ? `Your bot knows the ${count(known)} it has read. Next time we start with the others.`
              : `Your bot still knows the ${count(known)} it learned before.`}
          </p>
        )}
        {problem}
        {nextSteps("Try again")}
      </Card>
    );
  }

  if (known === 0) {
    return (
      <Card className="flex flex-col gap-4 break-words">
        <h2 className="font-heading text-h3">Your bot knows no pages</h2>
        <p>
          You removed every page it learned from {bot?.website_url}, and removed pages don't come
          back. If the address is wrong, change it.
        </p>
        {problem}
        {nextSteps("Learn again")}
      </Card>
    );
  }

  const missed = job.failed + job.skipped;
  return (
    <Card className="flex flex-col items-start gap-4">
      <h2 className="font-heading text-h3">Your bot has learned {count(known)}</h2>
      {job.left_out > 0 && (
        <>
          <p>
            We read your most important pages. {count(job.left_out)}{" "}
            {job.left_out === 1 ? "was" : "were"} left out, because your plan is full.
          </p>
          {!inSetup && <SeePlans />}
        </>
      )}
      {missed > 0 && <p>We didn't read {count(missed)}. The list of pages says why.</p>}
      {problem}
      {action ?? (
        <>
          {question}
          {startButton("Learn again")}
        </>
      )}
    </Card>
  );
}

/** The way to the list of pages, for screens that don't show it. */
export function SeePages() {
  return (
    <Link href="/app/bot/knows" className={buttonClass({ variant: "secondary" })}>
      See what it knows
    </Link>
  );
}
