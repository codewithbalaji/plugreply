import type { ComponentProps, ReactNode } from "react";

type Props = { children: ReactNode; about?: string } & Omit<ComponentProps<"input">, "type">;

/** One of several choices. All with the same `name` are one question. A tap on the words counts too. */
export function Radio({ children, about, ...props }: Props) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3 py-1.5">
      <input
        type="radio"
        className="size-6 shrink-0 cursor-pointer rounded-full accent-action outline-none focus-visible:shadow-focus"
        {...props}
      />
      <span>
        {children}
        {about && <span className="block text-small text-ink-muted">{about}</span>}
      </span>
    </label>
  );
}
