import type { RemoveResponse } from "@bellreply/shared/schemas/pdfs";
import { Button } from "@bellreply/ui/button";
import { Modal } from "@bellreply/ui/modal";
import { useState } from "react";
import { ask } from "../../../../../lib/send";

/** Asks before the bot forgets a page, an answer or a PDF, and removes it. */
export function RemoveBox(props: {
  what: "page" | "answer" | "PDF";
  sourceId: string;
  name: string;
  /** What the owner should know before. */
  note?: string;
  /** `changed`: it was removed, or we can't be sure. `fileLeft`: but its file couldn't be deleted yet. */
  close: (changed: boolean, fileLeft?: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function remove() {
    setBusy(true);
    const { data, error } = await ask<RemoveResponse>("DELETE", `/api/sources/${props.sourceId}`);
    setBusy(false);
    setError(error);
    if (data) props.close(true, data.fileLeft);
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
