import type { ReactNode } from "react";

/** What a screen shows before there is anything in it: what will appear here, and the next step if there is one. */
export function EmptyState(props: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <div className="mb-2 grid size-18 place-items-center rounded-full bg-brand-tint text-brand-tint-ink">
        {props.icon}
      </div>
      <h2 className="font-heading text-h2">{props.title}</h2>
      <p className="max-w-prose text-ink-muted">{props.children}</p>
      {props.action}
    </div>
  );
}
