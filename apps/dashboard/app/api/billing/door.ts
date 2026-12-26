import type { Db } from "@bellreply/db/client";
import { billingOf } from "@bellreply/db/functions";
import type { Database } from "@bellreply/db/types";
import { AppError } from "@bellreply/shared/errors";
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
import { ownAccount, ownerRoute, waiting } from "../../../lib/owner-route";

const noPage = "We couldn't open the payment page. Please try again.";
/** When Dodo refuses or doesn't answer, by the step that failed. All others: "That didn't work." */
const failed: Record<string, string> = {
  create_customer: noPage,
  checkout: noPage,
  open_page: noPage,
  close_page: noPage,
  subscriptions: noPage,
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
  /** The owner's name from the sign-in. Can be empty. */
  name: string;
  /** What we know: the customer number, the plan that runs or isn't paid, and an open payment page. */
  billing: Awaited<ReturnType<typeof billingOf>>;
};

/**
 * Runs a route about the signed-in owner's plan. No route changes the plan here: it changes when Dodo tells us
 * (api/webhooks/dodo). None works for a deleted account. `buying`: only named accounts that
 * we have let in, and none with a free offer.
 */
export function door<Answer>(
  request: Request,
  { buying }: { buying: boolean },
  run: (door: Door) => Promise<Answer>,
): Promise<Response> {
  return ownerRoute(request, async (supabase) => {
    const { id: accountId, name, plan_source: source, let_in_at } = await ownAccount(supabase);
    if (buying && !let_in_at) throw waiting();
    const from = dodoSettings();
    if (!from && !buying) {
      throw new AppError("PAYMENTS_DOWN", "That doesn't work right now. Please try again later.");
    }
    if (!from || (buying && (source === "beta" || !mayBuy(from, accountId)))) {
      throw new AppError("CANT_BUY_YET", "You can't buy a plan yet.");
    }
    const db = secretDb();
    const billing = await billingOf(db, { accountId });
    try {
      return await run({
        supabase,
        db,
        from,
        dodo: dodo(from),
        accountId,
        name,
        billing,
      });
    } catch (thrown) {
      if (!(thrown instanceof DodoError)) throw thrown;
      dodoFailed(thrown, accountId);
      throw new AppError(
        "PAYMENTS_DOWN",
        failed[thrown.step] ?? "That didn't work. Please try again.",
      );
    }
  });
}

/** Only codes: Dodo's own words can hold an email. */
export function dodoFailed({ step, status, code }: DodoError, accountId: string) {
  console.error(JSON.stringify({ event: "dodo_failed", accountId, step, status, code }));
}

/**
 * The owner's plan as Dodo has it now. Ours can be some seconds old: without asking, somebody who has just paid could
 * lose the plan at once. When it is over there, Dodo's message about it is on its way or got lost. Only that message
 * may change the plan, so here we only tell the operator.
 */
export async function planNow({ billing, dodo }: Door): Promise<DodoSubscription> {
  // One that was never paid gives no plan. Buying again ends it (./checkout).
  if (!billing.subscription?.isPaid) {
    throw new AppError("NOT_FOUND", "You don't have a paid plan. Open Plan and billing again.");
  }
  const now = await dodo.subscription(billing.subscription.id);
  if (now.status === "cancelled" || now.status === "expired" || now.status === "failed") {
    outOfStep(now);
    throw new AppError(
      "PLAN_CLOSED",
      "This plan has ended. It can take a few minutes until you see that here. Please try again later.",
    );
  }
  return now;
}

/** Dodo and our database disagree about a subscription. After a minute they shouldn't any more (docs/07, Runbooks). */
export function outOfStep(at: Pick<DodoSubscription, "subscription_id" | "status">) {
  const { subscription_id: subscriptionId, status } = at;
  console.warn(JSON.stringify({ event: "billing_out_of_step", subscriptionId, status }));
}

/** Where the owner comes back to. */
export const backUrl = () => `${process.env.APP_URL}/app/plan`;
/** The same after paying. The page then waits for the new plan; the address itself changes nothing. */
export const paidUrl = () => `${backUrl()}?paid=1`;
