import { AppError } from "@bellreply/shared/errors";
import type { SubscriptionStatus } from "@bellreply/shared/schemas/billing";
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

const over: SubscriptionStatus[] = ["cancelled", "expired", "failed"];
/** Dodo charges nothing for it any more. */
export const isOver = (status: SubscriptionStatus) => over.includes(status);

/** All that the customer has at Dodo and isn't over, with the payments of each. */
async function stillOpen(dodo: Dodo, customerId: string) {
  const found = await dodo.subscriptionsOf(customerId);
  return Promise.all(
    found
      .filter(({ status }) => !isOver(status))
      .map(async (one) => ({ ...one, payments: await dodo.paymentsOf(one.subscription_id) })),
  );
}

/** Ends them now. When Dodo says 409, the first payment is paid or under way after all. */
const endEach = (
  endNow: Dodo["endNow"],
  ends: { subscription_id: string }[],
  notFinished: () => AppError,
) =>
  Promise.all(
    ends.map(({ subscription_id }) =>
      endNow(subscription_id).catch((error: unknown) => {
        throw error instanceof DodoError && error.status === 409 ? notFinished() : error;
      }),
    ),
  );

/**
 * Before an account is deleted: ends everything that the customer has at Dodo, so nothing is charged any more. Close an
 * open payment page first. While money can still come, it ends nothing and stops the owner. Safe to repeat. False: there
 * was nothing to end.
 */
export async function endEverything(dodo: Dodo, customerId: string): Promise<boolean> {
  const open = await stillOpen(dodo, customerId);
  const waits = open.some(({ payments, ...one }) =>
    // The first payment can be missing in the list for a moment. Later there is none: a trial, or a page that was left.
    payments.length === 0
      ? isNew(one)
      : payments.some((payment) => {
          const money = moneyOf(payment);
          return money === "comes" || (money === "begun" && isNew(payment));
        }),
  );
  if (waits) throw notDeleted();
  // Its answer can get lost, and two requests can come at once: what counts is that it is over.
  const end = (id: string) =>
    dodo.endNow(id).catch(async (error: unknown) => {
      const now = await dodo.subscription(id).catch(() => undefined);
      if (!now || !isOver(now.status)) throw error;
    });
  // The paid ones last: Dodo can still refuse to end one whose first payment comes just now, and then the owner, whose
  // account stays, must not have lost the plan.
  const isPaid = ({ payments }: (typeof open)[number]) =>
    payments.some((one) => moneyOf(one) === "paid");
  const unpaid = open.filter((one) => !isPaid(one));
  await endEach(end, unpaid, notDeleted);
  await endEach(end, open.filter(isPaid), notDeleted);
  return open.length > 0;
}
const notDeleted = () =>
  new AppError(
    "HAS_PLAN",
    "A payment was started and isn't finished yet, so we deleted nothing. Please try again in 30 minutes. With UPI it can take up to 3 days.",
  );

/**
 * Another page could be paid too, so before the owner gets one: a look at all that the customer has at Dodo. A plan
 * that is paid, or whose money can still come, stops the owner. The others that aren't over are ended.
 * `goesOn`: the owner gets the page back on which a payment was begun, so that payment is no reason to stop.
 */
export async function refuseSecond(dodo: Dodo, customerId: string, goesOn: boolean): Promise<void> {
  const open = await stillOpen(dodo, customerId);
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
  await endEach(dodo.endNow, ends, notFinished);
}

/** True for an owner who has just paid, and for one who left the page: Dodo doesn't know which for some minutes. */
const notFinished = () =>
  new AppError(
    "HAS_PLAN",
    "A payment was started and isn't finished yet. If you paid, your plan changes by itself soon. If you didn't, please try again in 30 minutes.",
  );
