import type { MyPlan } from "@plugreply/shared/schemas/plan";
import { Progress } from "@plugreply/ui/progress";
import { amount, day } from "../../../../components/PlanNotice";

/** On Home and on the plan's own screen. */
export function MessagesLeft({ plan }: { plan: MyPlan }) {
  const left = Math.max(0, plan.msg_limit - plan.used);
  return (
    <div className="flex w-full flex-col gap-3">
      <h2 className="font-heading text-h3">
        {`Messages left this month: ${amount(left)} of ${amount(plan.msg_limit)}`}
      </h2>
      <Progress label="Messages left this month" value={left} max={plan.msg_limit} />
      <p className="text-ink-muted">{`New messages on ${day(plan.resets_on)}`}</p>
    </div>
  );
}
