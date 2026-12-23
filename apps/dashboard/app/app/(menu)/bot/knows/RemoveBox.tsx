import { Button } from "@plugreply/ui/button";
import { Modal } from "@plugreply/ui/modal";
import { useState } from "react";
import { send } from "../../../../../lib/send";

/** Asks before the bot forgets a page, an answer or a PDF, and removes it. */
export function RemoveBox(props: {
  what: "page" | "answer" | "PDF";
  sourceId: string;
  name: string;
  /** What the owner should know before. */
  note?: string;
  /** `changed`: it was removed, or we can't be sure. */
  close: (changed: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function remove() {
    setBusy(true);
    const problem = await send("DELETE", `/api/sources/${props.sourceId}`);
    setBusy(false);
    setError(problem);
    if (!problem) props.close(true);
  }
  // Once it is being removed, it's too late to keep it. The box stays until we know how it went.
  const keep = () => {
    if (!busy) props.close(!!error);
  };

  return (
    <Modal
      title={`Remove this ${props.what}?`}
      onClose={keep}
      actions={
        <>
          <Button variant="secondary" disabled={busy} onClick={keep}>
            Keep it
          </Button>
          <Button disabled={busy} onClick={remove}>
            {busy ? "Removing…" : `Remove ${props.what}`}
          </Button>
        </>
      }
    >
      <p>
        Your bot will forget “{props.name}”. {props.note}
      </p>
      {error && (
        <p role="alert" className="mt-3 text-small font-semibold text-error">
          {error}
        </p>
      )}
    </Modal>
  );
}
