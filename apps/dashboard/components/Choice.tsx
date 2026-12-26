import { ChevronDown } from "lucide-react";
import { type ComponentProps, useId } from "react";

/** One of a short list, for a question that the owner may skip. It looks like TextInput. */
export function Choice({
  label,
  choices,
  error,
  ...props
}: {
  label: string;
  /** What we save, and the words for it. */
  choices: Record<string, string>;
  error?: string;
} & ComponentProps<"select">) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-label">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-help` : undefined}
          className={`h-control-md w-full appearance-none rounded-md border-[1.5px] bg-surface pr-11 pl-3.5 text-body text-ink outline-none focus:border-action focus:shadow-focus ${error ? "border-error" : "border-border-strong"}`}
          {...props}
        >
          <option value="">Choose, if you like</option>
          {Object.entries(choices).map(([key, words]) => (
            <option key={key} value={key}>
              {words}
            </option>
          ))}
        </select>
        <ChevronDown
          size={20}
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-muted"
        />
      </div>
      {error && (
        <p id={`${id}-help`} role="alert" className="text-small font-semibold text-error">
          {error}
        </p>
      )}
    </div>
  );
}
