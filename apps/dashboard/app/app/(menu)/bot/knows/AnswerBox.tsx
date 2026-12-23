import { limits } from "@plugreply/shared/limits";
import { faqRequest } from "@plugreply/shared/schemas/faqs";
import { Button } from "@plugreply/ui/button";
import { Modal } from "@plugreply/ui/modal";
import { TextArea, TextInput } from "@plugreply/ui/text-input";
import { type FormEvent, useId, useState } from "react";
import { useOwner } from "../../../../../components/Owner";
import { send } from "../../../../../lib/send";

/** What the owner starts from. With an id it changes that answer. */
export type AnswerText = { id?: string; question: string; answer: string };

/** Says how much is left to type, once it gets close. */
function left(text: string, max: number, near: number): string | undefined {
  const more = max - text.length;
  if (more > near) return;
  const letters = Math.abs(more) === 1 ? "letter" : "letters";
  return more < 0 ? `${-more} ${letters} too many` : `${more} ${letters} left`;
}

/** The box to add or change an answer. It stays open, with what was typed, until saving worked. */
export function AnswerBox({
  start,
  close,
}: {
  start: AnswerText;
  close: (saved: boolean) => void;
}) {
  const { bot } = useOwner();
  const form = useId();
  const [question, setQuestion] = useState(start.question);
  const [answer, setAnswer] = useState(start.answer);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    const typed = faqRequest.safeParse({ sourceId: start.id, question, answer });
    const issues = typed.error?.issues ?? [];
    setErrors(Object.fromEntries(issues.map((issue) => [issue.path[0], issue.message])));
    setProblem(undefined);
    if (!typed.success) return;
    setBusy(true);
    const error = await send("POST", `/api/bots/${bot?.id}/faqs`, typed.data);
    setBusy(false);
    setProblem(error);
    if (!error) close(true);
  }
  const leave = () => {
    if (!busy) close(false);
  };

  return (
    <Modal
      title={start.id ? "Change this answer" : "Add an answer"}
      onClose={leave}
      actions={
        <>
          <Button variant="secondary" disabled={busy} onClick={leave}>
            Don't save
          </Button>
          <Button type="submit" form={form} disabled={busy}>
            {busy ? "Saving…" : "Save answer"}
          </Button>
        </>
      }
    >
      <form id={form} onSubmit={save} noValidate className="flex flex-col gap-4">
        <TextInput
          label="Question"
          placeholder="Do you deliver on Sundays?"
          autoComplete="off"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          hint={left(question, limits.question, 50)}
          error={errors.question}
        />
        <TextArea
          label="Answer"
          value={answer}
          onChange={(event) => setAnswer(event.target.value)}
          hint={left(answer, limits.answer, 200)}
          error={errors.answer}
        />
        {problem && (
          <p role="alert" className="text-small font-semibold text-error">
            {problem}
          </p>
        )}
      </form>
    </Modal>
  );
}
