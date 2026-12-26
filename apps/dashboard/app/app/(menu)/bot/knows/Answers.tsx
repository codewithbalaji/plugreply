import { Badge } from "@bellreply/ui/badge";
import { Button } from "@bellreply/ui/button";
import { EmptyState } from "@bellreply/ui/empty-state";
import { MessageCircleQuestion, Pencil, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useOwner } from "../../../../../components/Owner";
import { inPlan, PlanIsFull, SeePlans } from "../../../../../components/PlanNotice";
import { send } from "../../../../../lib/send";
import { supabase } from "../../../../../lib/supabase";
import { AnswerBox, type AnswerText } from "./AnswerBox";
import { ListView, pageSize, useList } from "./list";
import { RemoveBox } from "./RemoveBox";
import { lateMs, slowMs, useWatch } from "./watch";

async function read(botId: string, from: number) {
  const db = supabase();
  const signal = AbortSignal.timeout(20_000);
  const [answers, used, account] = await Promise.all([
    db
      .from("sources")
      .select("id, faq_question, faq_answer, status, status_reason, updated_at", { count: "exact" })
      .eq("bot_id", botId)
      .eq("type", "faq")
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + pageSize - 1)
      .abortSignal(signal),
    // The plan counts the answers of all the owner's bots. Row-level security keeps it to theirs.
    db
      .from("sources")
      .select("id", { count: "exact", head: true })
      .eq("type", "faq")
      .abortSignal(signal),
    db.from("accounts").select("plans(max_faqs)").abortSignal(signal).single(),
  ]);
  // 416: past the end
  if (from > 0 && (answers.status === 416 || answers.data?.length === 0)) return;
  if (answers.error || used.error || account.error) throw new Error("Couldn't load");
  return {
    from,
    rows: answers.data,
    total: answers.count ?? 0,
    used: used.count ?? 0,
    max: account.data.plans.max_faqs,
  };
}
type Answer = NonNullable<Awaited<ReturnType<typeof read>>>["rows"][number];

/** The answers the owner typed. `adding` asks for the box, and `draft` is a new answer that isn't saved yet. */
export function Answers(props: {
  adding: boolean;
  setAdding: (adding: boolean) => void;
  draft?: AnswerText;
  setDraft: (draft: AnswerText | undefined) => void;
}) {
  const { adding, setAdding, draft, setDraft } = props;
  const { bot } = useOwner();
  const watch = useWatch<Answer>();
  const answers = useList((from) => read(bot?.id ?? "", from), {
    poll: ({ rows }) => watch.next(rows),
  });
  const [typing, setTyping] = useState<AnswerText>();
  const [removing, setRemoving] = useState<Answer>();
  const { list } = answers;
  const isFull = !!list && list.used >= list.max;
  const fullNote = useRef<HTMLParagraphElement>(null);

  // Every way to the box waits for the list, so a full plan is said before anyone types.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when it is asked for, or the list comes
  useEffect(() => {
    if (!adding || !list) return;
    setAdding(false);
    if (isFull) return fullNote.current?.focus();
    // The reply got lost, but it was saved.
    const isSaved = list.rows.some(
      ({ id, faq_question, faq_answer }) =>
        id === draft?.id &&
        faq_question === draft.question.trim() &&
        faq_answer === draft.answer.trim(),
    );
    const empty = { id: crypto.randomUUID(), isNew: true, question: "", answer: "" };
    setTyping((!isSaved && draft) || empty);
  }, [adding, list]);

  const addButton = (
    <Button disabled={isFull} onClick={() => setAdding(true)}>
      Add an answer
    </Button>
  );

  return (
    <section className="flex flex-col gap-3">
      {list && list.total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-small text-ink-muted">{inPlan(list.used, list.max, "answers")}</p>
          {addButton}
        </div>
      )}
      {isFull && (
        <div className="flex flex-col gap-3">
          <p ref={fullNote} tabIndex={-1} className="outline-none">
            <PlanIsFull used={list.used} max={list.max} one="an answer" many="answers" />
          </p>
          <SeePlans />
        </div>
      )}
      <ListView
        of={answers}
        what="answers"
        empty={
          <EmptyState
            icon={<MessageCircleQuestion size={32} aria-hidden />}
            title="No answers yet"
            action={addButton}
          >
            Type a question your visitors ask, and the answer. Your bot will learn it.
          </EmptyState>
        }
      >
        {list?.rows.map((answer) => (
          <AnswerRow
            key={answer.id}
            answer={answer}
            waited={watch.waited(answer)}
            sent={() => {
              watch.sent(answer.id);
              answers.reload();
            }}
            change={() =>
              setTyping({
                id: answer.id,
                question: answer.faq_question ?? "",
                answer: answer.faq_answer ?? "",
              })
            }
            remove={() => setRemoving(answer)}
          />
        ))}
      </ListView>
      {typing && (
        <AnswerBox
          start={typing}
          close={(unsaved) => {
            setTyping(undefined);
            if (typing.isNew) setDraft(unsaved);
            if (!unsaved) {
              watch.sent(typing.id);
              if (typing.isNew) answers.setFrom(0); // new ones come first
            }
            answers.reload(); // also when it failed: the reply can be lost after it was saved
          }}
        />
      )}
      {removing && (
        <RemoveBox
          what="answer"
          sourceId={removing.id}
          name={removing.faq_question ?? ""}
          close={(changed) => {
            setRemoving(undefined);
            if (changed) answers.reload();
          }}
        />
      )}
    </section>
  );
}

type State = { tone: "success" | "error" | "info"; badge: string; help?: string; again?: boolean };

/** What is going on with an answer, and whether trying again can help. */
function stateOf(answer: Answer, waited: number): State {
  const { status, status_reason: reason } = answer;
  if (status === "pending") {
    let help = "Your bot will use this within a minute.";
    if (waited >= slowMs) help = "This is taking a bit longer.";
    if (waited >= lateMs) help = "This is taking longer than it should.";
    return { tone: "info", badge: "Waiting", help, again: waited >= lateMs };
  }
  if (status === "learned" && !reason) return { tone: "success", badge: "Learned" };
  const why =
    reason === "daily_limit"
      ? "Your bot can't learn more today. Please try again tomorrow."
      : // Also when the queue refuses. It doesn't say if its free amount for the day is used up.
        "Something went wrong. Please try again. If it still doesn't work, try again tomorrow.";
  return status === "learned"
    ? {
        tone: "error",
        badge: "Not updated",
        help: `Your bot still uses the old answer. ${why}`,
        again: true,
      }
    : { tone: "error", badge: "Not learned", help: why, again: true };
}

function AnswerRow(props: {
  answer: Answer;
  waited: number;
  sent: () => void;
  change: () => void;
  remove: () => void;
}) {
  const { answer } = props;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const { tone, badge, help, again } = stateOf(answer, props.waited);
  const question = answer.faq_question ?? "";

  // Without the text: another phone may have changed it since this one loaded.
  async function tryAgain() {
    setBusy(true);
    setError(await send("POST", `/api/sources/${answer.id}/learn`));
    setBusy(false);
    props.sent();
  }

  return (
    <li className="flex items-start gap-3 rounded-lg border border-border bg-surface p-4">
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
        <p className="w-full font-semibold break-words">{question}</p>
        <p className="line-clamp-3 w-full break-words whitespace-pre-line text-ink-muted">
          {answer.faq_answer}
        </p>
        <Badge tone={tone}>{badge}</Badge>
        {help && <p className="text-small text-ink-muted">{help}</p>}
        {again && (
          <Button
            variant="secondary"
            aria-label={`Try again: ${question}`}
            disabled={busy}
            onClick={tryAgain}
          >
            {busy ? "One moment…" : "Try again"}
          </Button>
        )}
        {error && (
          <p role="alert" className="text-small font-semibold text-error">
            {error}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <Button
          variant="ghost"
          className="px-3"
          aria-label={`Change ${question}`}
          onClick={props.change}
        >
          <Pencil size={20} aria-hidden />
        </Button>
        <Button
          variant="ghost"
          className="px-3"
          aria-label={`Remove ${question}`}
          onClick={props.remove}
        >
          <Trash2 size={20} aria-hidden />
        </Button>
      </div>
    </li>
  );
}
