import { Button } from "@bellreply/ui/button";
import { Modal } from "@bellreply/ui/modal";
import { useState } from "react";
import { supabase } from "../../../../lib/supabase";

/** Asks before an enquiry is deleted, and deletes it. */
export function DeleteBox(props: {
  id: string;
  /** The name, or else the phone or email. */
  who: string;
  hasChat: boolean;
  /** `changed`: it is deleted, or we can't be sure. */
  close: (changed: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function remove() {
    setBusy(true);
    const { error } = await supabase()
      .from("leads")
      .delete()
      .eq("id", props.id)
      .select("id")
      .abortSignal(AbortSignal.timeout(20_000));
    setBusy(false);
    setFailed(!!error);
    if (!error) props.close(true); // also when another phone was first, and nothing was left to delete
  }
  // Once it is being deleted, it's too late to keep it. The box stays until we know how it went.
  const keep = () => {
    if (!busy) props.close(failed);
  };

  return (
    <Modal
      title="Delete this enquiry?"
      onClose={keep}
      actions={
        <>
          <Button variant="secondary" disabled={busy} onClick={keep}>
            Keep it
          </Button>
          <Button disabled={busy} onClick={remove}>
            {busy ? "Deleting…" : "Delete enquiry"}
          </Button>
        </>
      }
    >
      <p>
        The details of “{props.who}” will be gone for good. {props.hasChat && "The chat stays."}
      </p>
      {failed && (
        <p role="alert" className="mt-3 text-small font-semibold text-error">
          That didn't work. Check your internet and try again.
        </p>
      )}
    </Modal>
  );
}
