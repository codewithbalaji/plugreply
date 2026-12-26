import { limits } from "@bellreply/shared/limits";
import { faqRequest } from "@bellreply/shared/schemas/faqs";
import { Button } from "@bellreply/ui/button";
import { Modal } from "@bellreply/ui/modal";
import { TextArea, TextInput } from "@bellreply/ui/text-input";
import { type FormEvent, useId, useState } from "react";
import { useOwner } from "../../../../../components/Owner";
import { send } from "../../../../../lib/send";

/** The text of an answer. `isNew` until it is saved; its id is picked before, so saving twice makes one answer. */
export type AnswerText = { id: string; isNew?: boolean; question: string; answer: string };

/** Says how much is left to type, once it gets close. */
export function left(text: string, max: number, near: number): string | undefined {
  const more = max - [...text.trim()].length; // as it is checked: an emoji is one, spaces around it aren't saved
  if (more > near) return;
  const letters = Math.abs(more) === 1 ? "letter" : "letters";
  return more < 0 ? `${-more} ${letters} too many` : `${more} ${letters} left`;
}

/**
 * The box to add or change an answer. It stays open, with what was typed, until saving worked.
 * Closed without saving, it hands back the text.
 */
export function AnswerBox({
  start,
  note,
  close,
}: {
  start: AnswerText;
  /** What the owner should know about the question that is filled in. */
  note?: string;
  close: (unsaved?: AnswerText) => void;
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
    if (!error) close();
  }
  const leave = () => {
    if (!busy) close({ ...start, question, answer });
  };

  return (
    <Modal
      title={start.isNew ? "Add an answer" : "Change this answer"}
      onClose={leave}
      actions={
        <>
          <Button variant="secondary" disabled={busy} onClick={leave}>
            {start.isNew ? "Not now" : "Don't save"}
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
          onChange={(event) => {
            setQuestion(event.target.value);
            setErrors({ ...errors, question: "" });
          }}
          hint={left(question, limits.question, 50)}
          error={errors.question}
        />
        {note && <p className="text-small">{note}</p>}
        <TextArea
          label="Answer"
          value={answer}
          onChange={(event) => {
            setAnswer(event.target.value);
            setErrors({ ...errors, answer: "" });
          }}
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
