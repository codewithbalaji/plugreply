"use client";

import { Button } from "@plugreply/ui/button";
import { Card } from "@plugreply/ui/card";
import { LearningCard, SeePages, useLearning } from "../../../../../components/Learning";
import { useOwner } from "../../../../../components/Owner";
import { useUntil } from "../../../../../lib/until";
import { loadLook, shown, tryConfig } from "../look/saved";
import { TryChat } from "./TryChat";

/** How the bot looks and how much it may answer. The chat opens once it has learned something. */
async function read(botId: string) {
  const { row, showPoweredBy, aDay, learned } = await loadLook(botId);
  return { config: tryConfig(shown(row), showPoweredBy), aDay, learned };
}

export default function TryYourBot() {
  const { bot } = useOwner();
  const learning = useLearning();
  const { data, failed, again } = useUntil(bot?.id ?? "", read, ({ learned }) => learned);
  return (
    <>
      <h1 className="font-heading text-h1">Try your bot</h1>
      {failed && (
        <Card className="flex flex-col items-start gap-4">
          <p role="alert">We couldn't load this. Check your internet and try again.</p>
          <Button onClick={again}>Try again</Button>
        </Card>
      )}
      {data === undefined && !failed && (
        <p role="status" className="text-ink-muted">
          One moment…
        </p>
      )}
      {data?.learned === false && (
        <>
          <p>Your bot hasn't learned anything yet. Once it has, you can try it here.</p>
          <LearningCard learning={learning} action={<SeePages />} />
        </>
      )}
      {data?.learned && (
        <>
          <p>
            Ask what your visitors would ask. This doesn't use up your messages for the month, but
            it counts for the {data.aDay} answers your plan gives in 24 hours.
            {learning.running && " Your bot is still learning, so it doesn't know everything yet."}
          </p>
          <TryChat
            publicKey={bot?.public_key ?? ""}
            config={data.config}
            title="Try your bot"
            opening="Opening your bot…"
            problem="The chat didn't open. Check your internet and try again."
            className="h-[70dvh] max-h-150 min-h-96 max-w-md"
          />
        </>
      )}
    </>
  );
}
