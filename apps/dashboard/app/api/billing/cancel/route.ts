import { door, isOver, planNow } from "../door";

/** Ends the plan after the paid month. One that isn't paid ends at once, so the owner can choose again. */
export function POST(request: Request) {
  return door(request, { buying: false }, async (opened) => {
    const { dodo } = opened;
    const now = await planNow(opened);
    const id = now.subscription_id;
    if (isOver(now)) return {}; // Dodo's message about it is on its way
    if (now.status !== "active") {
      await dodo.endNow(id);
      return {};
    }
    if (now.scheduled_change) await dodo.forgetMoveDown(id);
    if (!now.cancel_at_next_billing_date) await dodo.endLater(id, true);
    return {};
  });
}
