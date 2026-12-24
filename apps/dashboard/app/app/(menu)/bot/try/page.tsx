"use client";

import { readLook } from "@plugreply/shared/schemas/bot-settings";
import { Button } from "@plugreply/ui/button";
import { Card } from "@plugreply/ui/card";
import { LearningCard, SeePages, useLearning } from "../../../../../components/Learning";
import { useOwner } from "../../../../../components/Owner";
import { supabase } from "../../../../../lib/supabase";
import { useUntil } from "../../../../../lib/until";
import { TryChat, type TryConfig } from "./TryChat";

/** How the bot looks, once it has learned something: a page, a PDF or an answer. */
async function read(botId: string): Promise<TryConfig | null> {
  const db = supabase();
  const signal = AbortSignal.timeout(20_000);
  const [learned, bot] = await Promise.all([
    db
      .from("sources")
      .select("id", { count: "exact", head: true })
      .eq("bot_id", botId)
      .eq("status", "learned")
      .abortSignal(signal),
    db
      .from("bots")
      .select("name, look, accounts(plans(show_powered_by))")
      .eq("id", botId)
      .abortSignal(signal)
      .single(),
  ]);
  if (learned.error || bot.error) throw learned.error ?? bot.error;
  if (!learned.count) return null;
  const { welcome, suggestions, ...look } = readLook(bot.data.look);
  return {
    name: bot.data.name,
    look,
    welcome,
    suggestedQuestions: suggestions,
    showPoweredBy: bot.data.accounts.plans.show_powered_by,
  };
}

export default function TryYourBot() {
  const { bot } = useOwner();
  const learning = useLearning();
  const { data: config, failed, again } = useUntil(bot?.id ?? "", read, (found) => found !== null);
  return (
    <>
      <h1 className="font-heading text-h1">Try your bot</h1>
      {failed && (
        <Card className="flex flex-col items-start gap-4">
          <p role="alert">We couldn't load this. Check your internet and try again.</p>
          <Button onClick={again}>Try again</Button>
        </Card>
      )}
      {config === undefined && !failed && (
        <p role="status" className="text-ink-muted">
          One moment…
        </p>
      )}
      {config === null && (
        <>
          <p>Your bot hasn't learned anything yet. Once it has, you can try it here.</p>
          <LearningCard learning={learning} action={<SeePages />} />
        </>
      )}
      {config && (
        <>
          <p>
            Ask what your visitors would ask. This doesn't use up your messages for the month.
            {learning.running && " Your bot is still learning, so it doesn't know everything yet."}
          </p>
          <TryChat publicKey={bot?.public_key ?? ""} config={config} />
        </>
      )}
    </>
  );
}
