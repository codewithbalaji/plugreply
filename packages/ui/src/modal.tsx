import { type ReactNode, useEffect, useId, useRef } from "react";

/**
 * A box over the page that asks for one decision. Show it by rendering it. The browser's own <dialog>
 * keeps the keyboard inside and closes on Escape.
 */
export function Modal(props: {
  title: string;
  children: ReactNode;
  /** The safe choice first. */
  actions: ReactNode;
  onClose: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = box.current;
    dialog?.showModal();
    return () => dialog?.close(); // gives the focus back to the button that opened it
  }, []);
  return (
    <dialog
      ref={box}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault(); // the parent takes it away
        props.onClose();
      }}
      // Chrome closes it anyway on a second Escape. Then it opens again, unless the parent takes it away.
      onClose={(event) => {
        event.currentTarget.showModal();
        props.onClose();
      }}
      className="m-auto w-full max-w-115 rounded-xl bg-surface p-6 text-ink shadow-lg backdrop:bg-scrim max-sm:mb-0 max-sm:max-w-full max-sm:rounded-b-none"
    >
      <div className="flex flex-col gap-4">
        <h2 id={id} className="font-heading text-h2 break-words">
          {props.title}
        </h2>
        <div className="break-words">{props.children}</div>
        <div className="mt-2 flex flex-wrap justify-end gap-3">{props.actions}</div>
      </div>
    </dialog>
  );
}
