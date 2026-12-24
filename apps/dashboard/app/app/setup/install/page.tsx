"use client";

import { buttonClass } from "@plugreply/ui/button";
import Link from "next/link";
import { Install } from "../../../../components/Install";
import { useLive } from "../../../../components/Live";
import { Logo } from "../../../../components/Logo";

/** The last step of setup. The same steps are under Your bot, for later. */
export default function SetupInstall() {
  const live = useLive();
  const isLive = !!live.data?.seenAt;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-5 px-4 py-6">
      <Logo />
      <h1 className="font-heading text-h1">Add your bot to your website</h1>
      <Install live={live} />
      <Link
        href="/app"
        className={buttonClass({ variant: isLive ? "primary" : "secondary", size: "lg" })}
      >
        {isLive ? "Go to Home" : "I'll do this later"}
      </Link>
    </main>
  );
}
