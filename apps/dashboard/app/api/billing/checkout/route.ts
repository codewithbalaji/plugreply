import { saveCheckout, saveCustomer } from "@plugreply/db/functions";
import { AppError } from "@plugreply/shared/errors";
import { choosePlanRequest, type PageResponse } from "@plugreply/shared/schemas/billing";
import { type Dodo, DodoError } from "../../../../lib/dodo";
import { backUrl, door, outOfStep, paidUrl } from "../door";

const hasPlan = () =>
  new AppError("HAS_PLAN", "You already have a plan. Open Plan and billing again.");

/** Dodo's page to pay for a first plan. Nothing is bought here. */
export function POST(request: Request) {
  return door(
    request,
    { buying: true },
    async ({ supabase, db, dodo, accountId, name, billing }): Promise<PageResponse> => {
      const { planId } = choosePlanRequest.parse(await request.json().catch(() => null));
      if (billing.subscription?.isPaid) throw hasPlan();

      let { customerId } = billing;
      const old = billing.checkout?.planId === planId ? billing.checkout.url : undefined;
      if (customerId) {
        const [isOpen] = await Promise.all([
          // When Dodo can't say, a new page is made.
          old && dodo.isOpen(old).catch(() => false),
          refuseSecond(dodo, customerId),
        ]);
        // The same page again, so pressing twice or on a second phone can't pay twice.
        if (old && isOpen) return { url: old };
        if (billing.checkout) await dodo.closePage(billing.checkout.url);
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
      // When two were made at the same moment, both get the first one. But never the page that is used up.
      const saved = await saveCheckout(db, { accountId, planId, url });
      return { url: saved === old ? url : saved };
    },
  );
}

/** After so long nobody comes back to a payment that was begun and left. */
const BEGUN_MS = 30 * 60_000;

/**
 * Another page could be paid too, so first a look at all that the customer has at Dodo. One that is paid, or whose
 * money is on its way, stops the owner. One that was never paid and isn't over is ended: its money could still come.
 */
async function refuseSecond(dodo: Dodo, customerId: string): Promise<void> {
  const over = ["cancelled", "expired", "failed"];
  const found = await dodo.subscriptionsOf(customerId);
  const open = found.filter(({ status }) => !over.includes(status));
  const payments = await Promise.all(open.map((one) => dodo.paymentsOf(one.subscription_id)));

  const paid = open.find((_, i) => payments[i]?.some(({ status }) => status === "succeeded"));
  if (paid) {
    outOfStep(paid); // Dodo's message about it isn't here yet
    throw new AppError(
      "HAS_PLAN",
      "You already have a plan. It can take a few minutes until you see it here. You don't need to pay again.",
    );
  }
  const waits = payments.flat().some(({ status, created_at }) => {
    if (status === "processing") return true; // with UPI for up to 3 days
    if (status === "failed" || status === "cancelled") return false;
    return Date.now() - Date.parse(created_at) < BEGUN_MS;
  });
  if (waits) throw notFinished();
  await Promise.all(
    open.map(({ subscription_id }) =>
      dodo.endNow(subscription_id).catch((error: unknown) => {
        // Dodo says so when the first payment is paid or under way after all.
        throw error instanceof DodoError && error.status === 409 ? notFinished() : error;
      }),
    ),
  );
}

/** True for an owner who has just paid, and for one who left the page: Dodo doesn't know which for some minutes. */
const notFinished = () =>
  new AppError(
    "HAS_PLAN",
    "A payment was started and isn't finished yet. If you paid, your plan changes by itself soon. If you didn't, please try again in 30 minutes.",
  );
