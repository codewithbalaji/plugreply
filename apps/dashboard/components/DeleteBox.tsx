import { confirmWord, deleteRequest } from "@bellreply/shared/schemas/deleting";
import { Button } from "@bellreply/ui/button";
import { Modal } from "@bellreply/ui/modal";
import { TextInput } from "@bellreply/ui/text-input";
import Link from "next/link";
import { type FormEvent, type ReactNode, useId, useState } from "react";
import { ask } from "../lib/send";
import { useOwner } from "./Owner";
import { Problem } from "./PaymentPage";

/** Asks before the bot or the whole account is deleted, and deletes it. The owner types a word: a tap can be a mistake. */
export function DeleteBox<Answer>(props: {
  what: "bot" | "account";
  method: "POST" | "DELETE";
  path: string;
  /** What goes, and what stays. */
  children: ReactNode;
  /** It is deleted. The screen changes then, and takes the box away. */
  done: (answer: Answer) => void;
  close: () => void;
}) {
  const { what } = props;
  const { reload } = useOwner();
  const form = useId();
  const [typed, setTyped] = useState("");
  const [isWrong, setIsWrong] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function remove(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const body = { confirm: typed };
    const isRight = deleteRequest.safeParse(body).success;
    setIsWrong(!isRight);
    if (!isRight) return;
    setBusy(true);
    setError(undefined);
    const { data, error } = await ask<Answer>(props.method, props.path, body);
    if (data) return props.done(data);
    setBusy(false);
    setError(error);
    reload(); // it can have worked all the same
  }
  // Once it is being deleted, it's too late to keep it. The box stays until we know how it went.
  const keep = () => {
    if (!busy) props.close();
  };

  return (
    <Modal
      title={`Delete your ${what}?`}
      readFirst
      onClose={keep}
      actions={
        <>
          <Button disabled={busy} onClick={keep}>{`Keep my ${what}`}</Button>
          <Button variant="secondary" type="submit" form={form} disabled={busy}>
            {busy ? "Deleting…" : `Delete ${what}`}
          </Button>
        </>
      }
    >
      <form id={form} onSubmit={remove} noValidate className="flex flex-col gap-3">
        {props.children}
        <TextInput
          label={`To go on, type: ${confirmWord}`}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            setIsWrong(false);
          }}
          error={isWrong ? `Please type the word ${confirmWord}.` : undefined}
        />
        <Problem>{error}</Problem>
      </form>
    </Modal>
  );
}

/** Before the enquiries are gone. */
export const KeepEnquiries = ({ children }: { children?: ReactNode }) => (
  <p>
    Want to keep your enquiries?{" "}
    <Link
      href="/app/leads"
      className="inline-flex min-h-12 items-center rounded-sm font-bold text-action-text underline outline-none focus-visible:shadow-focus"
    >
      Download them first.
    </Link>
    {children}
  </p>
);
