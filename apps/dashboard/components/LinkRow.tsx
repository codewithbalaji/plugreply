import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useId } from "react";

/** Around the rows: one box with a line between two of them. */
export const rowsClass = "divide-y divide-border rounded-lg border border-border bg-surface";

/** One row that leads to another screen. A screen reader reads the title as its name, and then the text below. */
export function LinkRow(props: {
  href: string;
  title: ReactNode;
  text?: string;
  icon?: ReactNode;
}) {
  const id = useId();
  const { href, title, text, icon } = props;
  return (
    <li>
      <Link
        href={href}
        aria-labelledby={id}
        aria-describedby={text && `${id}-text`}
        className="flex min-h-14 items-center gap-3 rounded-lg px-4 py-3 outline-none hover:bg-surface-sunken focus-visible:shadow-focus"
      >
        {icon}
        <span className="min-w-0 flex-1">
          <span id={id} className="block font-semibold">
            {title}
          </span>
          {text && (
            <span id={`${id}-text`} className="block text-small text-ink-muted">
              {text}
            </span>
          )}
        </span>
        <ChevronRight size={20} aria-hidden className="shrink-0 text-ink-muted" />
      </Link>
    </li>
  );
}
