import { limits } from "@bellreply/shared/limits";
import { websiteAddress, websiteCount } from "@bellreply/shared/schemas/bots";
import { Button } from "@bellreply/ui/button";
import { Card } from "@bellreply/ui/card";
import { TextInput } from "@bellreply/ui/text-input";
import { Trash2 } from "lucide-react";
import { type FormEvent, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { useOwner } from "./Owner";

/**
 * Changes the list as it is saved by now, because another tab may have changed it. Gives back what went wrong. When
 * something changes the bot between reading and saving, nothing is saved, and the owner can try again.
 */
async function save(botId: string, change: (websites: string[]) => string[]) {
  const failed = "We couldn't save this. Please try again.";
  const signal = AbortSignal.timeout(20_000);
  const bots = () => supabase().from("bots");
  const now = await bots()
    .select("allowed_domains, updated_at")
    .eq("id", botId)
    .abortSignal(signal)
    .single();
  if (now.error) return failed;
  // Only how many: an address from before a rule of ours must not be in the way of a good one.
  const { data: websites, error } = websiteCount.safeParse(change(now.data.allowed_domains));
  if (!websites) return error.issues[0]?.message;
  const saved = await bots()
    .update({ allowed_domains: websites })
    .eq("id", botId)
    .eq("updated_at", now.data.updated_at)
    .select("id")
    .abortSignal(signal);
  return saved.data?.[0] ? undefined : failed;
}

/** Where the button may work. Each change is saved at once. */
export function Addresses({ websites, changed }: { websites: string[]; changed: () => void }) {
  const botId = useOwner().bot?.id ?? "";
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string>();
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  const count = useRef<HTMLParagraphElement>(null);
  const isFull = websites.length >= limits.websites;

  async function run(change: (websites: string[]) => string[], done: string) {
    setBusy(true);
    setError(undefined);
    setSaid("");
    const problem = await save(botId, change).catch(
      () => "That didn't work. Check your internet and try again.",
    );
    setBusy(false);
    setError(problem);
    changed(); // also when it failed: the answer can get lost after it was saved
    if (problem) return;
    setSaid(done);
    setTyped("");
    count.current?.focus(); // the row, or the box, may be gone
  }

  function add(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const { data: host, error } = websiteAddress.safeParse(typed);
    setSaid("");
    setError(error?.issues[0]?.message);
    if (!host) return;
    if (websites.includes(host)) return setSaid(`${host} is already on your list.`);
    run(
      (now) => [...new Set([...now, host])],
      `Added ${host}. The button works there within a minute.`,
    );
  }

  return (
    <Card className="flex flex-col items-start gap-4 break-words">
      <h2 className="font-heading text-h3">Website addresses</h2>
      <p>Your chat button works only on these, with or without www.</p>
      <ul className="flex w-full flex-col gap-2">
        {websites.map((host) => (
          <li
            key={host}
            className="flex min-h-12 items-center justify-between gap-3 rounded-md border border-border pl-3.5"
          >
            <span className="min-w-0 break-words">{host}</span>
            {websites.length > 1 && (
              <Button
                variant="ghost"
                className="shrink-0 px-3.5"
                aria-label={`Remove ${host}`}
                onClick={() => {
                  if (busy) return;
                  run(
                    (now) => now.filter((other) => other !== host),
                    `Removed ${host}. The button goes away there within a minute.`,
                  );
                }}
              >
                <Trash2 size={20} aria-hidden />
              </Button>
            )}
          </li>
        ))}
      </ul>
      <div className="text-small text-ink-muted">
        <p role="status">{busy ? "Saving…" : said}</p>
        <p ref={count} tabIndex={-1} className="outline-none">
          {websites.length} of {limits.websites} addresses. {isFull && "Remove one to add another."}
          {websites.length === 1 && "Your bot needs at least one."}
        </p>
      </div>
      {isFull ? (
        error && (
          <p role="alert" className="text-small font-semibold text-error">
            {error}
          </p>
        )
      ) : (
        <form onSubmit={add} noValidate className="flex w-full flex-col items-start gap-3">
          <div className="w-full">
            <TextInput
              label="Another website address"
              hint="For example a blog or a second website of yours."
              name="website"
              inputMode="url"
              autoComplete="off"
              autoCapitalize="none"
              placeholder="blog.yourbusiness.in"
              value={typed}
              onChange={(event) => {
                setTyped(event.target.value);
                setError(undefined);
              }}
              error={error}
            />
          </div>
          <Button type="submit" variant="secondary">
            Add address
          </Button>
        </form>
      )}
    </Card>
  );
}
