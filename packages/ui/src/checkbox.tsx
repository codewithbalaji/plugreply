import { type ComponentProps, type ReactNode, useId } from "react";

type Props = { children: ReactNode; error?: string } & Omit<ComponentProps<"input">, "type">;

/** A box to tick. A tap on the words counts too. */
export function Checkbox({ children, error, ...props }: Props) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex min-h-12 cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-help` : undefined}
          className="size-6 shrink-0 cursor-pointer rounded-sm accent-action outline-none focus-visible:shadow-focus"
          {...props}
        />
        <span>{children}</span>
      </label>
      {error && (
        <p id={`${id}-help`} role="alert" className="text-small font-semibold text-error">
          {error}
        </p>
      )}
    </div>
  );
}
