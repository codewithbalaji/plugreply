import { saveCheckout, saveCustomer } from "@bellreply/db/functions";
import { AppError } from "@bellreply/shared/errors";
import { choosePlanRequest, type PageResponse } from "@bellreply/shared/schemas/billing";
import { DodoError } from "../../../../lib/dodo";
import { backUrl, door, paidUrl } from "../door";
import { refuseSecond } from "../payments";

const hasPlan = () =>
  new AppError("HAS_PLAN", "You already have a plan. Open Plan and billing again.");

/** So long the same page is given again. Dodo closes it after 20 minutes. */
const AGAIN_MS = 15 * 60_000;

/** Dodo's page to pay for a first plan. Nothing is bought here. */
export function POST(request: Request) {
  return door(
    request,
    { buying: true },
    async ({ supabase, db, dodo, accountId, name, billing }): Promise<PageResponse> => {
      const { planId } = choosePlanRequest.parse(await request.json().catch(() => null));
      if (billing.subscription?.isPaid) throw hasPlan();

      let { customerId } = billing;
      const old = billing.checkout;
      if (customerId) {
        const again =
          old?.planId === planId &&
          Date.now() - Date.parse(old.openedAt) < AGAIN_MS &&
          (await dodo.isOpen(old.url));
        // First close, then look: so we see what was paid on the old page until then.
        if (old && !again) await dodo.closePage(old.url);
        await refuseSecond(dodo, customerId, again);
        // The same page again, so pressing twice or on a second phone can't pay twice.
        if (old && again) return { url: old.url };
      } else {
        const { data } = await supabase.auth.getUser();
        const email = data.user?.email;
        if (!email) throw new AppError("UNAUTHORIZED", "Please sign in again.");
        // When two were made at the same moment, the first one saved counts.
        customerId = await saveCustomer(db, {
          accountId,
          customerId: await dodo.createCustomer(email, name.trim() || email),
        });
      }
      const url = await dodo
        .checkout({ customerId, planId, paidUrl: paidUrl(), backUrl: backUrl() })
        .catch((error: unknown) => {
          const second =
            error instanceof DodoError && error.code === "CUSTOMER_HAS_EXISTING_SUBSCRIPTION";
          throw second ? hasPlan() : error;
        });
      // When two were made at the same moment, both get the first one.
      const replaces = old?.url ?? null;
      return { url: await saveCheckout(db, { accountId, planId, url, replaces }) };
    },
  );
}
