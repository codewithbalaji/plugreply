import { useRef } from "react";
import { pollMs } from "./list";

// The worker needs seconds, and its last try starts after about a minute.
export const slowMs = 60_000;
// Later than this its message is probably lost, so Try again shows.
export const lateMs = 2 * 60_000;
const latePollMs = 30_000;

type Row = { id: string; status: string; status_reason: string | null; updated_at: string };

/**
 * How long this screen has watched each answer or PDF wait, and since when it was last sent. A phone's clock can
 * be wrong, but the time between two looks at it isn't.
 */
export function useWatch<Item extends Row>() {
  const since = useRef(new Map<string, number>());
  const time = (key: string) => since.current.get(key);
  const watched = ({ id, updated_at }: Item) => {
    const key = `${id} ${updated_at}`; // sent again is a new wait
    const start = time(key) ?? Date.now();
    since.current.set(key, start);
    return Date.now() - start;
  };
  return {
    /** For one that only counts from when this screen saw it. */
    watched,
    sent: (id: string) => since.current.set(id, Date.now()),
    /** With the clock too, for one that waited before this screen was open. */
    waited: (row: Item) => Math.max(watched(row), Date.now() - Date.parse(row.updated_at)),
    /** When to look again. After it was sent, "failed" can come from an older message, and the new one follows. */
    next: (rows: Item[]) => {
      const waiting = rows.filter(({ status }) => status === "pending");
      const isNew = (row: Item) => Date.now() - (time(row.id) ?? Number.NEGATIVE_INFINITY) < lateMs;
      const failed = rows.filter((row) => row.status !== "pending" && row.status_reason);
      if (failed.some(isNew) || waiting.some((row) => watched(row) < lateMs)) return pollMs;
      return waiting.length > 0 ? latePollMs : undefined;
    },
  };
}
