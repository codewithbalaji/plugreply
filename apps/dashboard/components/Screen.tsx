import type { ReactNode } from "react";
import { useFocus } from "../lib/focus";
import { Logo } from "./Logo";

/** A screen of its own, without the menu. It starts at its title, so that a screen reader reads it out. */
export function Screen({ title, children }: { title: string; children: ReactNode }) {
  const heading = useFocus<HTMLHeadingElement>();
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col items-start gap-8 px-4 py-6">
      <Logo />
      <div className="flex w-full flex-col items-start gap-5">
        <h1 ref={heading} tabIndex={-1} className="font-heading text-h1 outline-none">
          {title}
        </h1>
        {children}
      </div>
    </main>
  );
}
