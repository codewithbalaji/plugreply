import type { Db } from "@plugreply/db/client";
import { billingOf } from "@plugreply/db/functions";
import type { Database } from "@plugreply/db/types";
import { AppError } from "@plugreply/shared/errors";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type Dodo,
  DodoError,
  type DodoSettings,
  type DodoSubscription,
  dodo,
  dodoSettings,
  mayBuy,
} from "../../../lib/dodo";
import { secretDb } from "../../../lib/learning";
import { ownerRoute } from "../../../lib/owner-route";

const noPage = "We couldn't open the payment page. Please try again.";
/** When Dodo refuses or doesn't answer, by the step that failed. All others: "That didn't work." */
const failed: Record<string, string> = {
  create_customer: noPage,
  checkout: noPage,
  move_up: noPage,
  portal: "We couldn't open your bills. Please try again.",
};

type Door = {
  supabase: SupabaseClient<Database>;
  /** With the secret key. */
  db: Db;
  from: DodoSettings;
  dodo: Dodo;
  accountId: string;
  /** What we know: the customer number, the plan that runs or isn't paid, and an open payment page. */
  billing: Awaited<ReturnType<typeof billingOf>>;
};

/**
 * Runs a route about the signed-in owner's plan. No route changes the plan here: it changes when Dodo tells us
 * (api/webhooks/dodo). `buying`: only named accounts, and none with a free offer.
 */
export function door<Answer>(
  request: Request,
  { buying }: { buying: boolean },
  run: (door: Door) => Promise<Answer>,
): Promise<Response> {
  return ownerRoute(request, async (supabase) => {
    const { data, error } = await supabase.from("accounts").select("id, plan_source").single();
    if (error) throw error;
    const accountId = data.id;
    const from = dodoSettings();
    if (!from || (buying && (data.plan_source === "beta" || !mayBuy(from, accountId)))) {
      throw new AppError("CANT_BUY_YET", "You can't buy a plan yet.");
    }
    const db = secretDb();
    const billing = await billingOf(db, { accountId });
    try {
      return await run({ supabase, db, from, dodo: dodo(from), accountId, billing });
    } catch (thrown) {
      if (!(thrown instanceof DodoError)) throw thrown;
      const { step, status, code } = thrown;
      console.error(JSON.stringify({ event: "dodo_failed", accountId, step, status, code }));
      throw new AppError("PAYMENTS_DOWN", failed[step] ?? "That didn't work. Please try again.");
    }
  });
}

/**
 * The owner's plan as Dodo has it now. Ours can be some seconds old: without asking, somebody who has just paid could
 * lose the plan at once.
 */
export async function planNow({ billing, dodo }: Door): Promise<DodoSubscription> {
  if (!billing.subscription) {
    throw new AppError("NOT_FOUND", "You don't have a paid plan. Open Plan and billing again.");
  }
  return await dodo.subscription(billing.subscription.id);
}

export const isOver = ({ status }: DodoSubscription) =>
  status === "cancelled" || status === "expired" || status === "failed";

/** Where the owner comes back to. */
export const backUrl = () => `${process.env.APP_URL}/app/plan`;
/** The same after paying. The page then waits for the new plan; the address itself changes nothing. */
export const paidUrl = () => `${backUrl()}?paid=1`;
