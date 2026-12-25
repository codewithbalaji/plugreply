import { AppError } from "@plugreply/shared/errors";
import { type Dodo, DodoError, isBegun } from "../../../lib/dodo";
import { outOfStep } from "./door";

/** After so long nobody comes back to a payment that was begun and left. */
const BEGUN_MS = 30 * 60_000;
const isNew = (at: { created_at: string }) => Date.now() - Date.parse(at.created_at) < BEGUN_MS;

/** `comes`: the money is on its way, also in every state we don't know. With UPI that can take 3 days. */
function moneyOf({ status }: { status?: string | null }): "paid" | "begun" | "none" | "comes" {
  if (status === "succeeded") return "paid";
  if (status === "failed" || status === "cancelled") return "none";
  return isBegun(status) ? "begun" : "comes";
}

/** Whether money for an unpaid plan can still come, or came just now. Then the plan mustn't be ended. */
export async function moneyCanCome(dodo: Dodo, id: string): Promise<boolean> {
  const payments = await dodo.paymentsOf(id);
  const [newest] = payments.toSorted((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  if (newest && moneyOf(newest) === "paid") return true;
  return payments.some((one) => {
    const money = moneyOf(one);
    return money === "comes" || (money === "begun" && isNew(one));
  });
}

/**
 * Another page could be paid too, so before the owner gets one: a look at all that the customer has at Dodo. A plan
 * that is paid, or whose money can still come, stops the owner. The others that aren't over are ended.
 * `goesOn`: the owner gets the page back on which a payment was begun, so that payment is no reason to stop.
 */
export async function refuseSecond(dodo: Dodo, customerId: string, goesOn: boolean): Promise<void> {
  const over = ["cancelled", "expired", "failed"];
  const found = await dodo.subscriptionsOf(customerId);
  const open = await Promise.all(
    found
      .filter(({ status }) => !over.includes(status))
      .map(async (one) => ({ ...one, payments: await dodo.paymentsOf(one.subscription_id) })),
  );

  const paid = open.find(({ payments }) => payments.some((one) => moneyOf(one) === "paid"));
  if (paid) {
    outOfStep(paid); // Dodo's message about it isn't here yet
    throw new AppError(
      "HAS_PLAN",
      "You already have a plan. It can take a few minutes until you see it here. You don't need to pay again.",
    );
  }

  const ends = open.filter((one) => {
    const { status, payments } = one;
    if (payments.some((payment) => moneyOf(payment) === "comes")) throw notFinished();
    const begun = payments.filter((payment) => moneyOf(payment) === "begun");
    if (status !== "pending") {
      // The first payment of an active one can be missing in the list for a moment.
      if (begun.length > 0 || payments.length === 0) throw notFinished();
      return true;
    }
    const waits = payments.length > 0 ? begun.some(isNew) : isNew(one);
    if (waits && !goesOn) throw notFinished();
    return !waits;
  });
  await Promise.all(
    ends.map(({ subscription_id }) =>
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
