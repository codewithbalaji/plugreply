"use client";

import { Badge } from "@bellreply/ui/badge";
import { Button } from "@bellreply/ui/button";
import { Card } from "@bellreply/ui/card";
import { Circle, CircleCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  type Learning,
  LearningCard,
  takesButton,
  useLearning,
} from "../../../components/Learning";
import { LinkRow, rowsClass } from "../../../components/LinkRow";
import { useOwner } from "../../../components/Owner";
import { amount, usePlan } from "../../../components/PlanNotice";
import { useUntil } from "../../../lib/until";
import { AnswerBox, type AnswerText } from "./bot/knows/AnswerBox";
import { readStart, readWeek, type Start, toAsk } from "./home";
import { MessagesLeft } from "./plan/MessagesLeft";

/**
 * The first steps until the bot is live, then its last 7 days. The card about learning stands on top while the owner
 * can do something there, and it has the only filled button.
 */
export default function Home() {
  const { bot } = useOwner();
  const { plan } = usePlan();
  const learning = useLearning();
  // Asks again until a visitor's browser has shown the button, so that this screen changes by itself.
  const { data: start, failed, again } = useUntil(bot?.id ?? "", readStart, (now) => now.isLive);
  const { job, running, known = 0 } = learning;
  const hasLearned = job?.status === "done" && known > 0;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="min-w-0 font-heading text-h1 wrap-anywhere">{bot?.store_name}</h1>
        <div role="status">{start?.isLive && <Badge tone="success">Live</Badge>}</div>
      </div>
      {!hasLearned && <LearningCard learning={learning} />}
      {!start && !failed && hasLearned && <OneMoment />}
      {failed && !learning.failed && <NotLoaded again={again} />}
      {start?.isLive && <LastDays botId={bot?.id ?? ""} hasContact={start.hasContact} />}
      {start && !start.isLive && running !== undefined && takesButton(learning) && (
        <FirstSteps start={start} learning={learning} />
      )}
      {plan && (
        <Card>
          <MessagesLeft plan={plan} />
        </Card>
      )}
    </>
  );
}

const OneMoment = () => (
  <p role="status" className="text-ink-muted">
    One moment…
  </p>
);

const NotLoaded = ({ again }: { again: () => void }) => (
  <Card className="flex flex-col items-start gap-4">
    <p role="alert">We couldn't load this. Check your internet and try again.</p>
    <Button variant="secondary" onClick={again}>
      Try again
    </Button>
  </Card>
);

function Step(props: { isDone: boolean; href: string; title: string; text?: string }) {
  const { isDone, title, ...row } = props;
  return (
    <LinkRow
      {...row}
      icon={
        isDone ? (
          <CircleCheck size={24} aria-hidden className="shrink-0 text-success" />
        ) : (
          <Circle size={24} aria-hidden className="shrink-0 text-ink-muted" />
        )
      }
      title={
        <>
          {isDone && <span className="sr-only">Done: </span>}
          {title}
        </>
      }
    />
  );
}

/** What is left to do until visitors can chat. Each tick is something the database knows. */
function FirstSteps({ start, learning }: { start: Start; learning: Learning }) {
  const { job, running, known = 0 } = learning;
  const { asked, hasContact, knowsSomething } = start;
  const pages = known === 1 ? "1 page learned" : `${amount(known)} pages learned`;
  const leftOut = job?.left_out ?? 0;
  return (
    <section aria-labelledby="first-steps" className="flex flex-col gap-3">
      <h2 id="first-steps" className="font-heading text-h2">
        First steps
      </h2>
      <ul className={rowsClass}>
        {known > 0 && !running ? (
          <Step
            isDone
            href="/app/bot/knows"
            title={pages}
            text={
              leftOut > 0 ? `${amount(leftOut)} left out, because your plan is full` : undefined
            }
          />
        ) : knowsSomething && !running ? (
          <Step isDone href="/app/bot/knows" title="It has learned what you added" />
        ) : (
          <Step isDone={false} href="/app/bot/knows" title="Learn your website" />
        )}
        <Step
          isDone={asked >= toAsk}
          href="/app/bot/try"
          title={`Ask it ${toAsk} questions`}
          text={asked > 0 && asked < toAsk ? `${asked} of ${toAsk} so far` : undefined}
        />
        <Step isDone={hasContact} href="/app/bot/rules" title="Add your WhatsApp or email" />
        <Step isDone={false} href="/app/bot/install" title="Add it to your website" />
      </ul>
    </section>
  );
}

function LastDays({ botId, hasContact }: { botId: string; hasContact: boolean }) {
  const { data: week, failed, again } = useUntil(botId, readWeek, () => true);
  /** Once the owner has opened the box, no newer question takes this one's place, or what is typed would go. */
  const [held, setHeld] = useState<string>();
  const refresh = useEffectEvent(() => {
    if (!document.hidden) again();
  });
  useEffect(() => {
    const look = () => refresh();
    document.addEventListener("visibilitychange", look); // the owner comes back to this tab
    return () => document.removeEventListener("visibilitychange", look);
  }, []);
  if (failed) return <NotLoaded again={again} />;
  if (!week) return <OneMoment />;

  const { chats, enquiries, unanswered, aiFailed } = week;
  const question = held ?? week.open;
  const numbers = [
    { n: chats, words: chats === 1 ? "chat" : "chats", href: "/app/chats" },
    { n: enquiries, words: enquiries === 1 ? "enquiry" : "enquiries", href: "/app/leads" },
    { n: unanswered, words: "couldn't answer", href: "/app/chats?show=unanswered" },
  ];
  return (
    <>
      {aiFailed > 0 && (
        <div className="rounded-lg border border-warning bg-warning-tint p-4">
          <p>
            Our AI wasn't available, so your bot couldn't answer{" "}
            {aiFailed === 1 ? "1 question" : `${amount(aiFailed)} questions`} in the last 24 hours.{" "}
            {hasContact
              ? "Visitors see your contact buttons when this happens."
              : "Add your WhatsApp number, so they can reach you."}
          </p>
        </div>
      )}
      {!hasContact && (
        <ul className={rowsClass}>
          <Step
            isDone={false}
            href="/app/bot/rules"
            title="Add your WhatsApp or email"
            text="Then visitors can reach you when your bot doesn't know"
          />
        </ul>
      )}
      <section aria-labelledby="last-days">
        <Card className="flex flex-col gap-4">
          <h2 id="last-days" className="font-heading text-h3">
            Last 7 days
          </h2>
          {chats + enquiries + unanswered === 0 ? (
            <div>
              <p className="font-semibold">No chats in the last 7 days.</p>
              <p>Your bot is on your website. When a visitor asks something, you see it here.</p>
            </div>
          ) : (
            <ul className="-mx-3 grid grid-cols-3">
              {numbers.map(({ n, words, href }) => (
                <li key={words}>
                  <Link
                    href={href}
                    className="flex h-full min-h-12 flex-col items-center rounded-md px-1 py-2 text-center outline-none hover:bg-surface-sunken focus-visible:shadow-focus"
                  >
                    <span className="font-heading text-h1">{amount(n)}</span>{" "}
                    <span className="text-small text-ink-muted">{words}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>
      {question && (
        <CouldNotAnswer key={question} question={question} hold={() => setHeld(question)} />
      )}
    </>
  );
}

/** The newest question without an answer, with the box to add one. */
function CouldNotAnswer({ question, hold }: { question: string; hold: () => void }) {
  const [typing, setTyping] = useState<AnswerText>();
  /** Closed without saving. It is here until the owner leaves Home. */
  const [draft, setDraft] = useState<AnswerText>();
  const [isSaved, setIsSaved] = useState(false);
  return (
    <Card className="flex flex-col items-start gap-4">
      <h2 className="font-heading text-h3">It couldn't answer</h2>
      <ul data-owner-words className="w-full">
        <li className="wrap-anywhere">"{question}"</li>
      </ul>
      {isSaved ? (
        <Saved />
      ) : (
        <Button
          variant="secondary"
          onClick={() => {
            hold();
            setTyping(draft ?? { id: crypto.randomUUID(), isNew: true, question, answer: "" });
          }}
        >
          Add an answer
        </Button>
      )}
      {typing && (
        <AnswerBox
          start={typing}
          note="Other visitors can see this question. Take out names and numbers."
          close={(unsaved) => {
            setTyping(undefined);
            setDraft(unsaved);
            setIsSaved(!unsaved);
          }}
        />
      )}
    </Card>
  );
}

/** Gets the focus, because it stands where the button was. */
function Saved() {
  const words = useRef<HTMLParagraphElement>(null);
  useEffect(() => words.current?.focus(), []);
  return (
    <p ref={words} tabIndex={-1} className="font-semibold outline-none">
      Saved. Your bot will use this answer within a minute.
    </p>
  );
}
