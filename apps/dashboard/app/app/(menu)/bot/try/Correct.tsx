import { isGreeting } from "@plugreply/shared/greeting";
import { Button } from "@plugreply/ui/button";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useOwner } from "../../../../../components/Owner";
import { SeePlans } from "../../../../../components/PlanNotice";
import { supabase } from "../../../../../lib/supabase";
import { withoutContact } from "../../chats/one/question";
import { AnswerBox, type AnswerText } from "../knows/AnswerBox";

/**
 * What the box starts with. The owner's own answer to exactly this question is changed: a second one would say
 * something else than the first. Undefined: the plan has no room for a new one.
 */
async function startFor(botId: string, question: string): Promise<AnswerText | undefined> {
  const db = supabase();
  const signal = AbortSignal.timeout(20_000);
  const [same, used, account] = await Promise.all([
    db
      .from("sources")
      .select("id, faq_answer")
      .eq("bot_id", botId)
      .eq("type", "faq")
      .eq("faq_question", question)
      .order("created_at", { ascending: false })
      .limit(1)
      .abortSignal(signal),
    // The plan counts the answers of all the owner's bots. Row-level security keeps it to theirs.
    db
      .from("sources")
      .select("id", { count: "exact", head: true })
      .eq("type", "faq")
      .abortSignal(signal),
    db.from("accounts").select("plans(max_faqs)").abortSignal(signal).single(),
  ]);
  if (same.error || used.error || account.error) throw new Error("Couldn't load");
  const [old] = same.data;
  if (old) return { id: old.id, question, answer: old.faq_answer ?? "" };
  if ((used.count ?? 0) >= account.data.plans.max_faqs) return;
  return { id: crypto.randomUUID(), isNew: true, question, answer: "" };
}

/** Under an answer that is wrong: the owner types the right one. `asked` is the question as it was typed. */
export function Correct(props: {
  asked: string;
  /** What the owner should know, inside the box. */
  note: string;
  /** Stands there once it is saved. */
  saved: ReactNode;
  /** One of many on the screen. */
  quiet?: boolean;
}) {
  const { asked, note, saved, quiet } = props;
  const botId = useOwner().bot?.id ?? "";
  const [state, setState] = useState<"busy" | "typing" | "full" | "failed" | "saved">();
  /** Closed without saving, it is here until the owner leaves. */
  const [text, setText] = useState<AnswerText>();

  if (isGreeting(asked)) return null; // we answer those ourselves, and never with the owner's words
  if (state === "saved") return <Saved>{saved}</Saved>;

  async function open() {
    if (text) return setState("typing");
    setState("busy");
    try {
      const start = await startFor(botId, withoutContact(asked));
      setText(start);
      setState(start ? "typing" : "full");
    } catch {
      setState("failed");
    }
  }

  return (
    <>
      <Button
        variant={quiet ? "ghost" : "secondary"}
        className={quiet ? "-ml-3 px-3" : ""}
        aria-label={`Correct this answer: ${asked}`}
        disabled={state === "busy"}
        onClick={open}
      >
        Correct this answer
      </Button>
      {state === "failed" && (
        <p role="alert" className="text-small font-semibold text-error">
          That didn't work. Check your internet and try again.
        </p>
      )}
      {state === "full" && (
        <>
          <p role="alert" className="text-small">
            Your plan is full. To add an answer, first make room in What it knows.
          </p>
          <SeePlans />
        </>
      )}
      {state === "typing" && text && (
        <AnswerBox
          start={text}
          note={note}
          close={(unsaved) => {
            if (unsaved) setText(unsaved);
            setState(unsaved ? undefined : "saved");
          }}
        />
      )}
    </>
  );
}

/** Gets the focus, because it stands where the button was. */
export function Saved({ children }: { children: ReactNode }) {
  const words = useRef<HTMLDivElement>(null);
  useEffect(() => words.current?.focus(), []);
  return (
    <div
      ref={words}
      tabIndex={-1}
      className="flex flex-col items-start gap-2 text-small font-semibold outline-none"
    >
      {children}
    </div>
  );
}
