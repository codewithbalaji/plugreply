import { type KeyboardEvent, type ReactNode, useId, useRef } from "react";

/** Switches between parts of one page. The arrow keys, Home and End move between the tabs. */
export function Tabs<Id extends string>(props: {
  label: string;
  tabs: { id: Id; name: string }[];
  open: Id;
  onOpen: (id: Id) => void;
  /** The part that is open. */
  children: ReactNode;
}) {
  const { tabs, open, onOpen } = props;
  const id = useId();
  const row = useRef<HTMLDivElement>(null);

  function move(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return; // the browser's own, such as Back
    const at = tabs.findIndex((tab) => tab.id === open);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: -1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const place = (to + tabs.length) % tabs.length;
    const next = tabs[place];
    if (!next) return;
    onOpen(next.id);
    row.current?.querySelectorAll("button")[place]?.focus();
  }

  return (
    <div className="flex flex-col gap-5">
      <div
        ref={row}
        role="tablist"
        aria-label={props.label}
        className="flex gap-1 overflow-x-auto border-b-[1.5px] border-border"
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`${id}-${tab.id}`}
            aria-selected={tab.id === open}
            aria-controls={`${id}-part`}
            tabIndex={tab.id === open ? 0 : -1}
            onClick={() => onOpen(tab.id)}
            onKeyDown={move}
            className="h-control-md border-b-[3px] border-transparent px-4 font-heading text-body font-bold whitespace-nowrap text-ink-muted outline-none focus-visible:rounded-sm focus-visible:shadow-focus aria-selected:border-action aria-selected:text-action-text"
          >
            {tab.name}
          </button>
        ))}
      </div>
      <div id={`${id}-part`} role="tabpanel" aria-labelledby={`${id}-${open}`}>
        {props.children}
      </div>
    </div>
  );
}
