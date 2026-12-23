import { vi } from "vitest";

/** One question to the database: the table and every step of the chain after it. */
export type Query = { table: string; steps: [name: string, ...args: unknown[]][] };
type Answer = { data?: unknown; error?: unknown; count?: number | null };

/** What each table answers. A test sets the ones it needs. */
export const answers: Record<string, (query: Query) => Answer | Promise<Answer>> = {};
export const step = (query: Query, name: string) => query.steps.find(([n]) => n === name)?.slice(1);

/** Accepts any chain (select, eq, order, ...) and answers when it is awaited. */
export function from(table: string, steps: Query["steps"] = []): unknown {
  return new Proxy(
    {},
    {
      get: (_, name: string) =>
        name === "then"
          ? (done: (answer: Answer) => void, failed: (error: unknown) => void) =>
              Promise.resolve()
                .then(async () => {
                  const answer = answers[table];
                  if (!answer) throw new Error(`No answer for ${table}`);
                  return {
                    data: null,
                    error: null,
                    count: null,
                    ...(await answer({ table, steps })),
                  };
                })
                .then(done, failed)
          : (...args: unknown[]) => from(table, [...steps, [name, ...args]]),
    },
  );
}

export const getSession = vi.fn();
export const signOut = vi.fn();
let tellGate: (event: string) => void = () => {};
/** Tells the page that the sign-in changed. */
export const tell = (event: string) => tellGate(event);

/** Stands in for lib/supabase. */
export const supabase = () => ({
  auth: {
    getSession,
    signOut,
    onAuthStateChange: (listener: typeof tellGate) => {
      tellGate = listener;
      return { data: { subscription: { unsubscribe: () => {} } } };
    },
  },
  from,
});
