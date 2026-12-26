"use client";

import { buttonClass } from "@plugreply/ui/button";
import Link from "next/link";
import { useState } from "react";
import { Install, type Person } from "../../../../components/Install";
import { useLive } from "../../../../components/Live";
import { StepTop } from "../StepTop";

/** The last step of setup. The same steps are under Your bot, for later. */
export default function SetupInstall() {
  const live = useLive();
  const isLive = !!live.data?.seenAt;
  const [person, setPerson] = useState<Person>();
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-5 px-4 py-6">
      <StepTop step={3} />
      <h1 className="font-heading text-h1">Add it to your website</h1>
      <Install live={live} onPerson={setPerson} />
      <Link
        href="/app"
        className={buttonClass({ variant: isLive ? "primary" : "secondary", size: "lg" })}
      >
        {/* Who sends the message has nothing left to do later. */}
        {isLive || person === "other" ? "Go to Home" : "I'll do it later"}
      </Link>
    </main>
  );
}
