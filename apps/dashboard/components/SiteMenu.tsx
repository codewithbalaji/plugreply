"use client";

import { Menu, X } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";

/**
 * The Menu button of the bar on a phone, and the panel under it. The browser opens and closes it, also without scripts.
 * Our code only closes it after a tap on a link or beside it, with Escape, and when the Tab key leaves it.
 */
export function SiteMenu({ children }: { children: ReactNode }) {
  const details = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const menu = details.current;
    if (!menu) return;
    const isOutside = (target: EventTarget | null) => !menu.contains(target as Node);
    const onClick = ({ target }: MouseEvent) => {
      if (isOutside(target) || (target as Element).closest("a")) menu.open = false;
    };
    const onFocus = ({ target }: FocusEvent) => {
      if (isOutside(target)) menu.open = false;
    };
    const onKey = ({ key }: KeyboardEvent) => {
      if (key !== "Escape" || !menu.open) return;
      menu.open = false;
      menu.querySelector("summary")?.focus();
    };
    document.addEventListener("click", onClick);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  return (
    <details ref={details} className="group -mr-2 bar:hidden">
      <summary className="flex min-h-12 min-w-12 cursor-pointer list-none items-center justify-center gap-2 rounded-md px-2 font-semibold text-ink outline-none hover:bg-surface-sunken focus-visible:shadow-focus [&::-webkit-details-marker]:hidden">
        {/* On the smallest phones there is only room for the icon. */}
        <span className="max-[22.5rem]:sr-only">Menu</span>
        <Menu aria-hidden className="group-open:hidden" />
        <X aria-hidden className="hidden group-open:block" />
      </summary>
      <div className="answer absolute inset-x-0 top-full flex max-h-[calc(100dvh-72px)] flex-col overflow-y-auto overscroll-contain border-y border-border bg-bg p-2 shadow-lg sm:right-8 sm:left-auto sm:w-80 sm:rounded-b-lg sm:border-x lg:right-16">
        {children}
      </div>
    </details>
  );
}
