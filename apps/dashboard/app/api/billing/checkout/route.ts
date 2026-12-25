import { saveCheckout, saveCustomer } from "@plugreply/db/functions";
import { AppError } from "@plugreply/shared/errors";
import { choosePlanRequest, type PageResponse } from "@plugreply/shared/schemas/billing";
import { DodoError } from "../../../../lib/dodo";
import { backUrl, door, paidUrl } from "../door";

const hasPlan = () =>
  new AppError("HAS_PLAN", "You already have a plan. Open Plan and billing again.");

/** Dodo's page to pay for a first plan. Nothing is bought here. */
export function POST(request: Request) {
  return door(
    request,
    { buying: true },
    async ({ supabase, db, dodo, accountId, billing }): Promise<PageResponse> => {
      const { planId } = choosePlanRequest.parse(await request.json().catch(() => null));
      if (billing.subscription) throw hasPlan();
      // The same page again, so pressing twice or on a second phone can't pay twice.
      if (billing.checkout?.planId === planId) return { url: billing.checkout.url };

      let { customerId } = billing;
      if (!customerId) {
        const { data } = await supabase.auth.getUser();
        const email = data.user?.email;
        if (!email) throw new AppError("UNAUTHORIZED", "Please sign in again.");
        // When two were made at the same moment, the first one saved counts.
        customerId = await saveCustomer(db, {
          accountId,
          customerId: await dodo.createCustomer(email),
        });
      }
      const url = await dodo
        .checkout({ customerId, planId, paidUrl: paidUrl(), backUrl: backUrl() })
        .catch((error: unknown) => {
          // Just bought on another phone, and Dodo's message isn't here yet.
          const bought =
            error instanceof DodoError && error.code === "CUSTOMER_HAS_EXISTING_SUBSCRIPTION";
          throw bought ? hasPlan() : error;
        });
      await saveCheckout(db, { accountId, planId, url });
      return { url };
    },
  );
}
