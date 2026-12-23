import type { ReactNode } from "react";

const tones = {
  success: "bg-success-tint text-success",
  error: "bg-error-tint text-error",
  info: "bg-info-tint text-info",
  neutral: "bg-surface-sunken text-ink-muted",
};

/** A status in one or two words. The word carries the meaning; the colour only backs it up. */
export function Badge({ tone, children }: { tone: keyof typeof tones; children: ReactNode }) {
  return (
    <span
      className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-small font-bold whitespace-nowrap before:size-2 before:rounded-full before:bg-current ${tones[tone]}`}
    >
      {children}
    </span>
  );
}
