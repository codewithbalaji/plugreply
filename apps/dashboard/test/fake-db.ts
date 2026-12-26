import { vi } from "vitest";

/** One question to the database: the table (or function) and every step of the chain after it. */
export type Query = { table: string; steps: [name: string, ...args: unknown[]][] };
type Answer = { data?: unknown; error?: unknown; count?: number | null };

/** An owner who is in and through the welcome page. */
export const settled = {
  deleted_at: null as string | null,
  let_in_at: "2026-12-26T10:00:00+00:00" as string | null,
  welcome_answers: {
    website: null as string | null,
    kind: null as string | null,
    heard_from: null as string | null,
    whatsapp: null as string | null,
  } as object | null,
  owner_yeses: [] as { what: string; is_yes: boolean; created_at: string }[],
};

/** What each table or function answers. A test sets the ones it needs. */
export const answers: Record<string, (query: Query) => Answer | Promise<Answer>> = {
  accounts: () => ({ data: settled }),
  has_password: () => ({ data: true }),
};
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

/** A call of a function, like list_chats. Its arguments are the first step: step(query, "rpc")?.[0] */
export const rpc = (name: string, args?: unknown) => from(name, [["rpc", args]]);

export const getSession = vi.fn();
export const signOut = vi.fn();
export const resetPasswordForEmail = vi.fn();
type Listener = (event: string, session: unknown) => void;
const listeners = new Set<Listener>();
/** Tells the page that the sign-in changed. */
export const tell = (event: string, session: unknown = null) => {
  for (const listener of listeners) listener(event, session);
};

/** Stands in for lib/supabase. */
export const supabase = () => ({
  auth: {
    getSession,
    signOut,
    resetPasswordForEmail,
    onAuthStateChange: (listener: Listener) => {
      listeners.add(listener);
      return { data: { subscription: { unsubscribe: () => listeners.delete(listener) } } };
    },
  },
  from,
  rpc,
});
