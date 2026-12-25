import type { MyPlan } from "@plugreply/shared/schemas/plan";
import { day } from "../../../../components/PlanNotice";

/** Which plan it is, in one line. */
export function planWords({ plan_name, plan_source, ends_at }: MyPlan) {
  if (plan_source !== "beta") return `You're on the ${plan_name} plan`;
  return `You have ${plan_name} for free${ends_at ? ` until ${day(ends_at)}` : ""}`;
}
