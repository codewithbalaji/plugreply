import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

/** Closed at first, so that all questions fit on a phone. The browser opens it, without our code. */
export function Question(props: { title: string; under?: "h1" | "h2"; children: ReactNode }) {
  const Heading = props.under === "h2" ? "h3" : "h2";
  return (
    <li>
      <details className="group">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-lg px-4 py-3 outline-none hover:bg-surface-sunken focus-visible:shadow-focus [&::-webkit-details-marker]:hidden">
          <Heading className="min-w-0 flex-1 font-semibold">{props.title}</Heading>
          <ChevronDown
            size={20}
            aria-hidden
            className="shrink-0 text-ink-muted group-open:rotate-180 motion-safe:transition-transform motion-safe:duration-200"
          />
        </summary>
        <div className="answer flex flex-col gap-3 px-4 pt-1 pb-4">{props.children}</div>
      </details>
    </li>
  );
}
