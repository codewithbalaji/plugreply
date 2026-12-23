import { type ComponentProps, type ReactNode, useId } from "react";

type Words = { label: string; hint?: string; error?: string };
type Wiring = { id: string; "aria-invalid"?: true; "aria-describedby"?: string; className: string };

function Field({
  label,
  hint,
  error,
  children,
}: Words & { children: (wiring: Wiring) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-label">
        {label}
      </label>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": error || hint ? `${id}-help` : undefined,
        className: `w-full rounded-md border-[1.5px] bg-surface px-3.5 text-body text-ink outline-none placeholder:text-ink-muted focus:border-action focus:shadow-focus ${error ? "border-error" : "border-border-strong"}`,
      })}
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

export function TextInput({ label, hint, error, ...props }: Words & ComponentProps<"input">) {
  return (
    <Field label={label} hint={hint} error={error}>
      {({ className, ...wiring }) => (
        <input {...wiring} className={`h-control-md ${className}`} {...props} />
      )}
    </Field>
  );
}

/** For text of more than one line. */
export function TextArea({ label, hint, error, ...props }: Words & ComponentProps<"textarea">) {
  return (
    <Field label={label} hint={hint} error={error}>
      {({ className, ...wiring }) => (
        <textarea {...wiring} rows={5} className={`py-3 ${className}`} {...props} />
      )}
    </Field>
  );
}
