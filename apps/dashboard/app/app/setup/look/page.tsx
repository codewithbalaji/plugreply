"use client";

import { buttonClass } from "@plugreply/ui/button";
import Link from "next/link";
import { Logo } from "../../../../components/Logo";
import { LookScreen } from "../../(menu)/bot/look/LookScreen";

const next = "/app/setup/install";

/** The shorter form of Your bot, Look. The website can still be read while it is open. */
export default function SetupLook() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-5 px-4 py-6 lg:max-w-5xl">
      <Logo />
      <h1 className="font-heading text-h1">Make it yours</h1>
      <p className="text-ink-muted">Everything is filled in already. Change what you like.</p>
      <LookScreen next={next} />
      <Link href={next} className={buttonClass({ variant: "ghost", size: "lg" })}>
        Skip this step
      </Link>
      <p className="text-center text-small text-ink-muted">
        You can change all of this later: open Your bot, then Look.
      </p>
    </main>
  );
}
