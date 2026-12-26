import { Button } from "@bellreply/ui/button";
import { useState } from "react";
import { supabase } from "../../../../../lib/supabase";

type Row = { id: string; left_out: string[] };
export type What = "page" | "PDF";

/** The pages or PDFs with a note to a chatbot, which the bot didn't learn (docs/01-product.md). */
export const withNotes = (botId: string, type: "page" | "pdf") =>
  supabase()
    .from("sources")
    .select("id, left_out")
    .eq("bot_id", botId)
    .eq("type", type)
    .not("left_out", "eq", "{}")
    .abortSignal(AbortSignal.timeout(20_000));

/** Another note on the page gives another mark. It keeps the page's words out of the browser's storage. */
function markOf({ id, left_out }: Row): string {
  let hash = 0;
  for (const letter of left_out.join("\n")) {
    hash = (Math.imul(hash, 31) + (letter.codePointAt(0) ?? 0)) | 0;
  }
  return `${id} ${hash}`;
}

const keyFor = (botId: string, what: What) => `left-out-hidden ${botId} ${what}`;
/** Some browsers refuse to keep anything. Then the box comes back the next time. */
function readHidden(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(saved) ? saved.map(String) : [];
  } catch {
    return [];
  }
}
function saveHidden(key: string, marks: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(marks));
  } catch {}
}

/** Says that something was left out, until the owner hides it on this phone. A new note brings it back. */
export function LeftOutBox(props: {
  botId: string;
  what: What;
  rows: Row[];
  /** The list below has only these. */
  showing: boolean;
  setShowing: (showing: boolean) => void;
}) {
  const { botId, what, rows, showing, setShowing } = props;
  const key = keyFor(botId, what);
  const [hidden, setHidden] = useState(() => readHidden(key));
  const marks = rows.map(markOf);
  if (marks.every((mark) => hidden.includes(mark))) return null;
  const where = `${what === "page" ? "on" : "in"} ${rows.length} ${what}${rows.length > 1 ? "s" : ""}`;
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-warning bg-warning-tint p-4">
      <div>
        <p role="status" className="font-semibold">
          We left something out {where}
        </p>
        <p>Some words there tell a chatbot what to say. Your bot doesn't use them.</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" onClick={() => setShowing(!showing)}>
          {showing ? `Show all ${what}s` : "Show"}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            saveHidden(key, marks);
            setHidden(marks);
            setShowing(false);
          }}
        >
          Hide
        </Button>
      </div>
    </div>
  );
}

/** What was left out of one page or PDF. A stranger may have written it, so it is only ever text. */
export function LeftOutNotes(props: {
  what: What;
  notes: string[];
  /** The page or PDF, for people who can't see the screen. */
  name: string;
  addAnswer: () => void;
}) {
  const { what, notes, name, addAnswer } = props;
  return (
    <div className="flex w-full flex-col items-start gap-2 text-small">
      {notes.map((note, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the notes of a page never move
        <p key={i} className="w-full break-words">
          Left out: "{note}"
        </p>
      ))}
      <p>
        <strong>Did you write this?</strong> If not, someone else may have put it there.{" "}
        {what === "page"
          ? 'Take it off your website, then tap "Learn again".'
          : "Remove this PDF, and upload one without these words."}
      </p>
      <p>If visitors should know it, add it as an answer.</p>
      <Button variant="secondary" aria-label={`Add an answer for ${name}`} onClick={addAnswer}>
        Add an answer
      </Button>
    </div>
  );
}
