import { Badge } from "@plugreply/ui/badge";
import { Button, buttonClass } from "@plugreply/ui/button";
import { Card } from "@plugreply/ui/card";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useUntil } from "../lib/until";
import { useOwner } from "./Owner";

/** After this the owner gets a list of what can be wrong. */
const lateMs = 2 * 60_000;

async function read(botId: string) {
  const { data, error } = await supabase()
    .from("bots")
    .select("allowed_domains, last_seen_at")
    .eq("id", botId)
    .abortSignal(AbortSignal.timeout(20_000))
    .single();
  if (error) throw error;
  return { websites: data.allowed_domains, seenAt: data.last_seen_at };
}

/** Where the button may work, and if a visitor's browser has shown it there. Asks again until it has. */
export const useLive = () =>
  useUntil(useOwner().bot?.id ?? "", read, ({ seenAt }) => seenAt !== null);
export type Live = ReturnType<typeof useLive>;

/** We know that the button was seen, not on which one of several addresses. */
const place = (websites: string[]) =>
  websites.length === 1 ? `on ${websites[0]}` : "on your website";

const time = (at: string) =>
  new Date(at).toLocaleString("en-IN", {
    day: "numeric",
    month: "long",
    hour: "numeric",
    minute: "2-digit",
  });

/** Is the button on the website? A new `copies` starts the two minutes again. */
export function LiveCard({ live, copies }: { live: Live; copies: number }) {
  const { bot } = useOwner();
  const [late, setLate] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: each copy starts the time again
  useEffect(() => {
    setLate(false);
    const timer = setTimeout(() => setLate(true), lateMs);
    return () => clearTimeout(timer);
  }, [copies]);

  if (live.failed) {
    return (
      <Card className="flex flex-col items-start gap-4">
        <p role="alert">We couldn't load this. Check your internet and try again.</p>
        <Button onClick={live.again}>Try again</Button>
      </Card>
    );
  }
  const { websites = [], seenAt } = live.data ?? {};
  const own = bot?.website_url ?? "";
  const isListed = websites.includes(own.replace(/^https:\/\/(www\.)?/, ""));
  const website = isListed || !websites[0] ? own : `https://${websites[0]}`;
  return (
    <Card className="flex flex-col items-start gap-4 break-words">
      <div role="status" className="flex flex-col items-start gap-2">
        {!live.data && <p className="text-ink-muted">One moment…</p>}
        {live.data && seenAt && (
          <>
            <Badge tone="success">Live</Badge>
            <h2 className="font-heading text-h3">Live {place(websites)}</h2>
            <p>Your visitors can chat with your bot. We last saw the button on {time(seenAt)}.</p>
          </>
        )}
        {live.data && !seenAt && (
          <>
            <h2 className="font-heading text-h3">We haven't seen your button yet</h2>
            <p>After you add the line, open your website once. This page then changes by itself.</p>
          </>
        )}
        {live.data && !seenAt && late && (
          <>
            <p className="font-semibold">Still nothing? Please check:</p>
            <ul className="flex list-disc flex-col gap-1 pl-5">
              <li>Did you press Save on your website?</li>
              <li>Is this the right address: {websites.join(", ")}?</li>
              <li>Is the whole line there?</li>
              <li>Does your website use a cache plugin? Then clear the cache.</li>
              <li>Open your website again, and wait a minute.</li>
            </ul>
          </>
        )}
      </div>
      {live.data && !seenAt && (
        <a
          href={website}
          target="_blank"
          rel="noreferrer"
          className={buttonClass({ variant: "secondary" })}
        >
          Open my website
        </a>
      )}
    </Card>
  );
}

/** The same in short, for Home. */
export function LiveHome() {
  const { data } = useLive();
  if (!data) return null; // the card about learning says when we can't load
  const { websites, seenAt } = data;
  return (
    <Card className="flex flex-col items-start gap-4 break-words">
      <div role="status" className="flex flex-col items-start gap-2">
        {seenAt && <Badge tone="success">Live</Badge>}
        <h2 className="font-heading text-h3">
          {seenAt ? "Your bot is live" : "Add your bot to your website"}
        </h2>
        <p>
          {seenAt
            ? `Visitors can chat with it ${place(websites)}.`
            : "It takes one line. Then your visitors can chat with your bot."}
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        {!seenAt && (
          <Link href="/app/bot/install" className={buttonClass()}>
            Add to your website
          </Link>
        )}
        <Link href="/app/bot/try" className={buttonClass({ variant: "secondary" })}>
          Try your bot
        </Link>
      </div>
    </Card>
  );
}
