"use client";

import { buttonClass } from "@plugreply/ui/button";
import Link from "next/link";
import { useEffect, useState } from "react";
import { LearningCard, SeePages, takesButton, useLearning } from "../../../../components/Learning";
import { Logo } from "../../../../components/Logo";
import { useOwner } from "../../../../components/Owner";
import { supabase } from "../../../../lib/supabase";

/** The first learn, with each page as it is learned. The owner can leave; reading goes on. */
export default function Reading() {
  const { bot } = useOwner();
  const learning = useLearning();
  const [titles, setTitles] = useState<{ id: string; title: string | null; url: string | null }[]>(
    [],
  );
  const { known = 0 } = learning;
  const botId = bot?.id ?? "";

  useEffect(() => {
    if (known === 0) return;
    let stale = false;
    supabase()
      .from("sources")
      .select("id, title, url")
      .eq("bot_id", botId)
      .eq("type", "page")
      .eq("status", "learned")
      .order("last_learned_at", { ascending: false })
      .limit(5)
      .then(({ data }) => {
        if (data && !stale) setTitles(data);
      });
    return () => {
      stale = true;
    };
  }, [botId, known]);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-6 px-4 py-6">
      <Logo />
      <h1 className="font-heading text-h1">Your website</h1>
      <LearningCard learning={learning} action={<SeePages />} />
      {known > 0 && titles.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-label">Newest pages</h2>
          <ul data-owner-words className="flex flex-col gap-2 break-words text-ink-muted">
            {titles.map(({ id, title, url }) => (
              <li key={id}>{title || url}</li>
            ))}
          </ul>
        </section>
      )}
      <div className="flex flex-col gap-3">
        {takesButton(learning) && (
          <Link href="/app/setup/install" className={buttonClass({ size: "lg" })}>
            Next: add it to your website
          </Link>
        )}
        {known > 0 && (
          <Link href="/app/bot/try" className={buttonClass({ variant: "secondary", size: "lg" })}>
            Try your bot
          </Link>
        )}
        <Link href="/app" className={buttonClass({ variant: "ghost", size: "lg" })}>
          Go to Home
        </Link>
      </div>
    </main>
  );
}
