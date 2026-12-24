import type { ComponentProps, ReactNode } from "react";

type Props = { children: ReactNode; about?: string; picture?: ReactNode } & Omit<
  ComponentProps<"input">,
  "type"
>;

/**
 * One of several choices. All with the same `name` are one question. A tap on the words counts too. With a picture it
 * is a card: the picture on top, for choices that stand next to each other.
 */
export function Radio({ children, about, picture, ...props }: Props) {
  const line = about && <span className="block text-small text-ink-muted">{about}</span>;
  return (
    <label
      className={
        picture
          ? "flex min-w-0 cursor-pointer flex-col gap-2 rounded-lg border-2 border-border p-2 wrap-anywhere has-checked:border-action-text"
          : "flex min-h-12 cursor-pointer items-center gap-3 py-1.5"
      }
    >
      {picture}
      <span className={picture ? "flex min-w-0 items-center gap-2 font-semibold" : "contents"}>
        <input
          type="radio"
          className="size-6 shrink-0 cursor-pointer rounded-full accent-action outline-none focus-visible:shadow-focus"
          {...props}
        />
        <span>
          {children}
          {!picture && line}
        </span>
      </span>
      {picture && line}
    </label>
  );
}
