import type { MyPlan } from "@bellreply/shared/schemas/plan";
import { day } from "../../../../components/PlanNotice";

export const isOver = (at: string | null) => !!at && Date.parse(at) <= Date.now();

const confirmingMs = 4 * 24 * 60 * 60_000;
/**
 * The payment date has passed and there is no news yet. With UPI that takes 2 to 3 days. After 4 days Dodo's message
 * can be lost, and the owner must be able to cancel again.
 */
export const isConfirming = (at: string | null) =>
  !!at && isOver(at) && Date.now() - Date.parse(at) < confirmingMs;

/** Which plan it is, in one line. */
export function planWords({ plan_name, plan_source, ends_at, ends_because }: MyPlan) {
  const until = ends_at ? ` until ${day(ends_at)}` : "";
  if (plan_source === "beta") return `You have ${plan_name} for free${until}`;
  const isEnding = ends_because === "cancelled" && !isOver(ends_at); // the night takes it away
  return `You're on the ${plan_name} plan${isEnding ? until : ""}`;
}
