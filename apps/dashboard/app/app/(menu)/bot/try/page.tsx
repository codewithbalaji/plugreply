"use client";

import { Button } from "@bellreply/ui/button";
import { Card } from "@bellreply/ui/card";
import { useState } from "react";
import { LearningCard, SeePages, useLearning } from "../../../../../components/Learning";
import { useOwner } from "../../../../../components/Owner";
import { useUntil } from "../../../../../lib/until";
import { loadLook, shown, tryConfig } from "../look/saved";
import { Correct } from "./Correct";
import { type Ask, type ChatState, TryChat } from "./TryChat";

/** They fit every business. The last one shows a promise that the owner doesn't make. */
const questions = [
  "What do you offer?",
  "What are your prices?",
  "How can I contact you?",
  "Are you open on Sunday?",
  "Do you give a guarantee?",
];

/** How the bot looks and how much it may answer. The chat opens once it has learned something. */
async function read(botId: string) {
  const { row, showPoweredBy, aDay, learned } = await loadLook(botId);
  return { config: tryConfig(shown(row), showPoweredBy), aDay, learned };
}

export default function TryYourBot() {
  const { bot } = useOwner();
  const learning = useLearning();
  const { data, failed, again } = useUntil(bot?.id ?? "", read, ({ learned }) => learned);
  const [ask, setAsk] = useState<Ask>();
  /** Undefined until the chat is there. */
  const [chat, setChat] = useState<ChatState>();
  const question = chat?.question;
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
        // On a computer the questions stand beside the chat, so that both are in view.
        <div className="flex flex-col gap-5 lg:grid lg:max-w-4xl lg:grid-cols-2 lg:grid-rows-[auto_auto_1fr] lg:items-start lg:gap-x-6">
          <section aria-labelledby="ask-these" className="flex max-w-md flex-col gap-3">
            <h2 id="ask-these" className="font-heading text-h3">
              Ask these 5. Is every answer right?
            </h2>
            {questions.map((text) => (
              <Button
                key={text}
                variant="secondary"
                className="w-full"
                disabled={!chat || chat.busy}
                onClick={() => setAsk({ text, fresh: false })}
              >
                {text}
              </Button>
            ))}
          </section>
          <p>
            Or type what your visitors would ask. This doesn't use up your messages for the month,
            but it counts for the {data.aDay} answers your plan gives in 24 hours.
            {learning.running && " Your bot is still learning, so it doesn't know everything yet."}
          </p>
          <TryChat
            publicKey={bot?.public_key ?? ""}
            config={data.config}
            title="Try your bot"
            opening="Opening your bot…"
            problem="The chat didn't open. Check your internet and try again."
            ask={ask}
            onChat={setChat}
            className="h-[70dvh] max-h-150 min-h-96 max-w-md lg:col-start-2 lg:row-span-3 lg:row-start-1"
          />
          {question && (
            <section
              aria-label="The last answer"
              className="flex max-w-md flex-col items-start gap-3"
            >
              <p>Is the last answer wrong, or a promise you don't make?</p>
              <Correct
                asked={question}
                note="Your visitors can see this question."
                saved={
                  <>
                    <p>
                      Saved. Your bot learns it within a minute. Then ask again and check the
                      answer. If your website says something else, change it there too.
                    </p>
                    <Button
                      variant="secondary"
                      onClick={() => setAsk({ text: question, fresh: true })}
                    >
                      Ask again
                    </Button>
                  </>
                }
              />
            </section>
          )}
        </div>
      )}
    </>
  );
}
