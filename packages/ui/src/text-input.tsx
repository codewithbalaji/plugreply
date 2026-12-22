import { type ComponentProps, useId } from "react";

type Props = { label: string; hint?: string; error?: string } & ComponentProps<"input">;

export function TextInput({ label, hint, error, ...props }: Props) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-label">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-help` : undefined}
        className={`h-control-md w-full rounded-md border-[1.5px] bg-surface px-3.5 text-body text-ink outline-none placeholder:text-ink-muted focus:border-action focus:shadow-focus ${error ? "border-error" : "border-border-strong"}`}
        {...props}
      />
      {error ? (
        <p id={`${id}-help`} role="alert" className="text-small font-semibold text-error">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-help`} className="text-small text-ink-muted">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
