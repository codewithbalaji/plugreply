import { Button } from "@bellreply/ui/button";
import { Card } from "@bellreply/ui/card";
import { type ReactNode, useEffect, useState } from "react";

export const pageSize = 50;
export const pollMs = 3000;

type Part = { from: number; total: number; rows: unknown[] };

/**
 * One part of a long list, 50 at a time. `read` gives nothing when that part is gone, because rows were
 * removed meanwhile. A new `again` loads it again, and so does `poll`, after the time it gives.
 */
export function useList<List extends Part>(
  read: (from: number) => Promise<List | undefined>,
  { again, poll }: { again?: string; poll?: (list: List) => number | undefined },
) {
  const [list, setList] = useState<List>();
  const [failed, setFailed] = useState(false);
  const [from, setFrom] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const loadAgain = () => setAttempt((n) => n + 1);

  // biome-ignore lint/correctness/useExhaustiveDependencies: read and poll are new each time, and don't count
  useEffect(() => {
    let stale = false;
    let timer: ReturnType<typeof setTimeout>;
    read(from).then(
      (found) => {
        if (stale) return;
        if (!found) return setFrom(Math.max(0, from - pageSize));
        setList(found);
        setFailed(false);
        const next = poll?.(found);
        if (next) timer = setTimeout(loadAgain, next);
      },
      () => {
        if (stale) return;
        setFailed(true);
        if (poll) timer = setTimeout(loadAgain, pollMs); // without internet for a moment
      },
    );
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [from, attempt, again]);

  const reload = () => {
    setFailed(false);
    loadAgain();
  };
  return { list, failed, from, setFrom, reload };
}

/** The list with its loading, error and empty states, and Back and Next. */
export function ListView(props: {
  of: ReturnType<typeof useList<Part>>;
  /** "pages", "PDFs" or "answers" */
  what: string;
  empty: ReactNode;
  children: ReactNode;
}) {
  const { list, failed, from, setFrom, reload } = props.of;
  return (
    <>
      {failed && (
        <Card className="flex flex-col items-start gap-4">
          <p role="alert">We couldn't load your {props.what}. Check your internet and try again.</p>
          <Button onClick={reload}>Try again</Button>
        </Card>
      )}
      {!list && !failed && (
        <p role="status" className="text-ink-muted">
          One moment…
        </p>
      )}
      {list?.total === 0 && props.empty}
      {list && list.total > 0 && (
        <ul data-owner-words className="flex flex-col gap-3">
          {props.children}
        </ul>
      )}
      {list && list.total > pageSize && (
        <nav aria-label={`More ${props.what}`} className="flex items-center justify-between gap-3">
          <Button
            variant="secondary"
            disabled={from === 0}
            onClick={() => setFrom(from - pageSize)}
          >
            Back
          </Button>
          <p className="text-small text-ink-muted">
            {list.from + 1} to {list.from + list.rows.length} of {list.total}
          </p>
          <Button
            variant="secondary"
            disabled={from + pageSize >= list.total}
            onClick={() => setFrom(from + pageSize)}
          >
            Next
          </Button>
        </nav>
      )}
    </>
  );
}
