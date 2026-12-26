import { DbError } from "@plugreply/db/functions";
import type { Database } from "@plugreply/db/types";
import { AppError, errorResponse } from "@plugreply/shared/errors";
import { mayUseWords } from "@plugreply/shared/schemas/bots";
import { deleteRequest } from "@plugreply/shared/schemas/deleting";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { z } from "zod";
import { env } from "../env";
import { canDelete } from "./deleting";

/** What the database's functions raise, in the owner's words. */
const raised = {
  NOT_FOUND: "We couldn't find that. Please open the page again.",
  NOT_CONFIRMED: mayUseWords.reload,
  JOB_RUNNING: "Your bot is still learning. Please wait until it's done.",
  HAS_PAGES: "Your bot has already learned this website, so its address can't change.",
  TOO_SOON: "Please try later. Your bot can learn once an hour, and 10 times a day.",
};

/** An id from the address of a route. It says which row, never whose. */
export function idFrom(value: string): string {
  if (!z.uuid().safeParse(value).success) throw new AppError("NOT_FOUND", raised.NOT_FOUND);
  return value;
}

/** The signed-in owner's own bot. Row-level security hides everybody else's. */
export async function ownBot(supabase: SupabaseClient<Database>, id: string) {
  const { data, error } = await supabase
    .from("bots")
    .select("id, account_id, status, website_url")
    .eq("id", idFrom(id))
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new AppError("NOT_FOUND", "We couldn't find your bot.");
  const { id: botId, account_id: accountId, status, website_url: address } = data;
  return { botId, accountId, status, address };
}

/** The signed-in owner's account, also a deleted one. Row-level security hides everybody else's. */
export async function anyAccount(supabase: SupabaseClient<Database>) {
  const { data, error } = await supabase
    .from("accounts")
    .select("id, name, plan_source, deleted_at, let_in_at")
    .single();
  if (error) throw error;
  return data;
}

/** The same, but nothing goes on in a deleted one. */
export async function ownAccount(supabase: SupabaseClient<Database>) {
  const account = await anyAccount(supabase);
  if (account.deleted_at) {
    throw new AppError(
      "ACCOUNT_DELETED",
      "This account will be deleted. To keep it, open PlugReply again.",
    );
  }
  return account;
}

/** For an owner whom we haven't let in yet: no bot, and no plan to buy. */
export const waiting = () =>
  new AppError("WAITING", "Your place isn't ready yet. You get an email when you can start.");

/** Both doors for deleting begin with this: it is switched on, and the owner typed the word. */
export async function readDelete(request: Request): Promise<void> {
  if (!canDelete()) throw new AppError("FORBIDDEN", "You can't delete this here yet.");
  deleteRequest.parse(await request.json().catch(() => null));
}

/**
 * Runs a server route for a signed-in owner and turns errors into the shape in docs/04.
 * `supabase` acts as that owner, so row-level security applies. Never take ids from the request.
 */
export async function ownerRoute(
  request: Request,
  run: (supabase: SupabaseClient<Database>) => Promise<unknown>,
): Promise<Response> {
  const requestId = crypto.randomUUID();
  let response: Response;
  try {
    // Only our own pages may send changes (docs/04, CSRF guard).
    const appUrl = process.env.APP_URL;
    if (!appUrl || request.headers.get("Origin") !== appUrl) {
      throw new AppError("FORBIDDEN", "This request didn't come from PlugReply.");
    }
    const jar = await cookies();
    const supabase = createServerClient<Database>(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      {
        cookieOptions: { sameSite: "lax", secure: appUrl.startsWith("https:") },
        cookies: {
          getAll: () => jar.getAll(),
          setAll: (all) => {
            for (const { name, value, options } of all) jar.set(name, value, options);
          },
        },
      },
    );
    // Asks Supabase, so a stolen or signed-out cookie doesn't count.
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw new AppError("UNAUTHORIZED", "Please sign in again.");
    response = Response.json(await run(supabase));
  } catch (thrown) {
    let error = thrown;
    if (error instanceof DbError && error.code in raised) {
      const code = error.code as keyof typeof raised;
      error = new AppError(code, raised[code]);
    }
    response = errorResponse(error);
    if (response.status === 500) {
      // The database's own words can hold what the owner typed, so only its code is logged.
      const { name, code } = error as { name?: string; code?: string };
      const route = new URL(request.url).pathname;
      console.error(JSON.stringify({ requestId, route, name, code }));
    }
  }
  response.headers.set("x-request-id", requestId);
  return response;
}
