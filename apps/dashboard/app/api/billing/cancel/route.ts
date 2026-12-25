import { AppError } from "@plugreply/shared/errors";
import { door, planNow } from "../door";
import { moneyCanCome } from "../payments";

/** Ends the plan after the paid month. One that isn't paid ends at once, so the owner can choose again. */
export function POST(request: Request) {
  return door(request, { buying: false }, async (opened) => {
    const { dodo } = opened;
    const now = await planNow(opened);
    const id = now.subscription_id;
    if (now.status !== "active") {
      if (await moneyCanCome(dodo, id)) {
        throw new AppError(
          "PLAN_CLOSED",
          "A payment for this plan was started and isn't finished yet. If you paid, your plan goes on by itself soon. If you didn't, please try again in 30 minutes.",
        );
      }
      await dodo.endNow(id);
      return {};
    }
    if (now.scheduled_change) await dodo.forgetMoveDown(id);
    if (!now.cancel_at_next_billing_date) await dodo.endLater(id, true);
    return {};
  });
}
