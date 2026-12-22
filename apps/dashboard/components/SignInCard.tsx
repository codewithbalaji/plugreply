import { Card } from "@plugreply/ui/card";
import type { ReactNode } from "react";
import { Logo } from "./Logo";

/** The one centred card that every sign-in screen uses. */
export function SignInCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <Card className="flex w-full max-w-md flex-col gap-4">
        <Logo />
        <h1 className="font-heading text-h1">{title}</h1>
        {children}
      </Card>
    </main>
  );
}
