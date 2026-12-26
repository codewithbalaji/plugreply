import { Card } from "@bellreply/ui/card";
import type { ReactNode } from "react";
import { Logo } from "./Logo";
import { ThemeSwitch } from "./ThemeSwitch";

/** The one centred card for sign-in screens and "Page not found". */
export function SignInCard({
  title,
  hasSwitch = false,
  children,
}: {
  title: string;
  /** The button for light and dark. */
  hasSwitch?: boolean;
  children: ReactNode;
}) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <Card className="flex w-full max-w-md flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <Logo height={40} />
          {hasSwitch && <ThemeSwitch />}
        </div>
        <h1 className="font-heading text-h1">{title}</h1>
        {children}
      </Card>
    </main>
  );
}
