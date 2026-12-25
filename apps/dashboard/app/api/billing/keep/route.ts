import { AppError } from "@plugreply/shared/errors";
import { door, isOver, planNow } from "../door";

/** Undoes a planned end, or a planned move to a smaller plan. */
export function POST(request: Request) {
  return door(request, { buying: false }, async (opened) => {
    const { dodo } = opened;
    const now = await planNow(opened);
    const id = now.subscription_id;
    if (isOver(now)) {
      throw new AppError("PLAN_CLOSED", "This plan has ended. Open Plan and billing again.");
    }
    if (now.cancel_at_next_billing_date) await dodo.endLater(id, false);
    if (now.scheduled_change) await dodo.forgetMoveDown(id);
    return {};
  });
}
