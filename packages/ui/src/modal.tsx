import { type ReactNode, useEffectEvent, useId, useLayoutEffect, useRef } from "react";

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
  /** Begins at the title although there is a field: these words must be read before anybody types. */
  readFirst?: boolean;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const id = useId();
  // By itself the browser gives the focus to the first button, and a long box on a phone opens at its end.
  const open = useEffectEvent(() => {
    box.current?.showModal();
    const field = !props.readFirst && box.current?.querySelector<HTMLElement>("input, textarea");
    (field || title.current)?.focus();
  });
  // useEffect would close it too late: once the box is off the page, the browser no longer gives the focus back.
  useLayoutEffect(() => {
    const dialog = box.current;
    open();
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
      onClose={() => {
        open();
        props.onClose();
      }}
      className="m-auto w-full max-w-115 rounded-xl bg-surface p-6 text-ink shadow-lg backdrop:bg-scrim max-sm:mb-0 max-sm:max-w-full max-sm:rounded-b-none"
    >
      <div className="flex flex-col gap-4">
        <h2
          ref={title}
          id={id}
          tabIndex={-1}
          className="font-heading text-h2 break-words outline-none"
        >
          {props.title}
        </h2>
        <div className="break-words">{props.children}</div>
        <div className="mt-2 flex flex-wrap justify-end gap-3">{props.actions}</div>
      </div>
    </dialog>
  );
}
