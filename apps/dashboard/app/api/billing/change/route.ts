import { AppError } from "@plugreply/shared/errors";
import {
  type ChangeResponse,
  choosePlanRequest,
  paidPlanId,
} from "@plugreply/shared/schemas/billing";
import { DodoError, planOf } from "../../../../lib/dodo";
import { door, paidUrl, planNow } from "../door";

/** Up: Dodo's page, and the plan changes after paying. Down: planned for the next payment date. */
export function POST(request: Request) {
  return door(request, { buying: true }, async (opened): Promise<ChangeResponse> => {
    const { planId } = choosePlanRequest.parse(await request.json().catch(() => null));
    const { dodo, from } = opened;
    const now = await planNow(opened);
    if (now.status === "past_due" || now.status === "on_hold") {
      throw new AppError(
        "PLAN_CLOSED",
        "Your last payment didn't go through. Please pay it first, or cancel the plan and choose again.",
      );
    }
    if (now.status !== "active") {
      throw new AppError(
        "PLAN_CLOSED",
        "This plan can't be changed now. Open Plan and billing again.",
      );
    }
    // Dodo refuses this too. Undoing it here could charge an owner who then doesn't pay for the new plan.
    if (now.cancel_at_next_billing_date) {
      throw new AppError(
        "PLAN_CLOSED",
        'Your plan is about to end. Choose "Keep my plan" first, then change it.',
      );
    }
    const current = planOf(from, now.product_id);
    if (!current) throw new Error("The plan's product isn't in our settings");
    if (current === planId) {
      throw new AppError(
        "HAS_PLAN",
        now.scheduled_change
          ? 'You still have this plan. To stay on it, choose "Keep my plan".'
          : "You already have this plan.",
      );
    }

    const id = now.subscription_id;
    const { options } = paidPlanId; // from small to big
    if (options.indexOf(planId) < options.indexOf(current)) {
      await dodo.moveDown(id, planId).catch(inOwnerWords);
      return { url: null };
    }
    const url = await dodo.moveUp(id, planId, paidUrl()).catch(inOwnerWords);
    return { url: url ?? paidUrl() }; // nothing to pay: our own page waits for the new plan
  });
}

/** True for an owner who has just paid, and for one who left the page: Dodo doesn't know which for some minutes. */
const started =
  "A payment for this change was started and isn't finished yet. If you didn't pay, please try again in 15 minutes.";
/** Why Dodo can't change the plan now. A second payment would charge twice. */
const waits: Record<string, string> = {
  PLAN_CHANGE_PAYMENT_IN_PROGRESS: started,
  PENDING_PLAN_CHANGE_EXISTS: started,
  PLAN_CHANGE_PAYMENT_ALREADY_COMPLETED:
    "You have already paid for this change. Your plan changes by itself in a few minutes.",
  PREVIOUS_PAYMENT_PENDING:
    "Your last payment is still being confirmed. With UPI this can take 2 to 3 days. Please change your plan after that.",
};
function inOwnerWords(error: unknown): never {
  const words = error instanceof DodoError && waits[error.code];
  throw words ? new AppError("PLAN_CLOSED", words) : error;
}
