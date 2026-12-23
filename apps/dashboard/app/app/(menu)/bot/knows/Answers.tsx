import { Badge } from "@plugreply/ui/badge";
import { Button } from "@plugreply/ui/button";
import { EmptyState } from "@plugreply/ui/empty-state";
import { MessageCircleQuestion, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { useOwner } from "../../../../../components/Owner";
import { send } from "../../../../../lib/send";
import { supabase } from "../../../../../lib/supabase";
import { AnswerBox, type AnswerText } from "./AnswerBox";
import { ListView, pageSize, useList } from "./list";
import { RemoveBox } from "./RemoveBox";

// The worker needs seconds, and gives up after about a minute. Later than this, its message is lost.
// shortcut: trusts the phone's clock. A wrong one shows Try again too early or too late, which does no harm.
const lateMs = 2 * 60_000;

async function read(botId: string, from: number) {
  const db = supabase();
  const [answers, used, account] = await Promise.all([
    db
      .from("sources")
      .select("id, faq_question, faq_answer, status, status_reason, updated_at", { count: "exact" })
      .eq("bot_id", botId)
      .eq("type", "faq")
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + pageSize - 1),
    // The plan counts the answers of all the owner's bots. Row-level security keeps it to theirs.
    db.from("sources").select("id", { count: "exact", head: true }).eq("type", "faq"),
    db.from("accounts").select("plans(max_faqs)").single(),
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

const isWaiting = ({ status, updated_at }: Answer) =>
  status === "pending" && Date.now() - Date.parse(updated_at) < lateMs;

/** The answers the owner typed. `typing` is what the open box starts from. */
export function Answers(props: {
  typing?: AnswerText;
  setTyping: (from: AnswerText | undefined) => void;
}) {
  const { typing, setTyping } = props;
  const { bot } = useOwner();
  const answers = useList((from) => read(bot?.id ?? "", from), {
    poll: ({ rows }) => rows.some(isWaiting),
  });
  const [removing, setRemoving] = useState<Answer>();
  const { list } = answers;
  const isFull = !!list && list.used >= list.max;
  const addButton = (
    <Button disabled={isFull} onClick={() => setTyping({ question: "", answer: "" })}>
      Add an answer
    </Button>
  );

  return (
    <section className="flex flex-col gap-3">
      {list && list.total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-small text-ink-muted">
            {list.used} of the {list.max} answers in your plan
          </p>
          {addButton}
        </div>
      )}
      {isFull && <p>Your plan is full. Remove an answer to add a new one.</p>}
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
            botId={bot?.id ?? ""}
            answer={answer}
            reload={answers.reload}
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
          close={(saved) => {
            setTyping(undefined);
            if (!saved) return;
            if (!typing.id) answers.setFrom(0); // new ones come first
            answers.reload();
          }}
        />
      )}
      {removing && (
        <RemoveBox
          what="answer"
          sourceId={removing.id}
          name={removing.faq_question ?? ""}
          close={(removed) => {
            setRemoving(undefined);
            if (removed) answers.reload();
          }}
        />
      )}
    </section>
  );
}

type State = { tone: "success" | "error" | "info"; badge: string; help?: string; again?: boolean };

/** What is going on with an answer, and whether trying again can help. */
function stateOf(answer: Answer): State {
  const { status, status_reason: reason } = answer;
  if (isWaiting(answer)) {
    return { tone: "info", badge: "Waiting", help: "Your bot will use this within a minute." };
  }
  if (status === "pending") {
    const help = "This is taking longer than it should.";
    return { tone: "info", badge: "Waiting", help, again: true };
  }
  if (status === "learned" && !reason) return { tone: "success", badge: "Learned" };
  const why =
    reason === "daily_limit"
      ? "Your bot can't learn more today. Please try again tomorrow."
      : "Something went wrong. Please try again.";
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
  botId: string;
  answer: Answer;
  reload: () => void;
  change: () => void;
  remove: () => void;
}) {
  const { botId, answer } = props;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const { tone, badge, help, again } = stateOf(answer);
  const question = answer.faq_question ?? "";

  // Saving the same text again sends it to the worker again.
  async function tryAgain() {
    setBusy(true);
    const same = { sourceId: answer.id, question, answer: answer.faq_answer };
    setError(await send("POST", `/api/bots/${botId}/faqs`, same));
    setBusy(false);
    props.reload();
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
