"use client";

import type { MyPlan } from "@plugreply/shared/schemas/plan";
import { Button } from "@plugreply/ui/button";
import { Card } from "@plugreply/ui/card";
import { usePlan } from "../../../../components/PlanNotice";
import { MessagesLeft } from "./MessagesLeft";
import { PlanCards } from "./PlanCards";
import { planWords } from "./words";

export default function PlanAndBilling() {
  const { plan, failed, again } = usePlan();
  return (
    <>
      <h1 className="font-heading text-h1">Plan and billing</h1>
      {failed && (
        <Card className="flex flex-col items-start gap-4">
          <p role="alert">We couldn't load your plan. Check your internet and try again.</p>
          <Button onClick={again}>Try again</Button>
        </Card>
      )}
      {!plan && !failed && (
        <Card>
          <p role="status" className="text-ink-muted">
            One moment…
          </p>
        </Card>
      )}
      {plan && (
        <>
          <Current plan={plan} />
          {plan.plan_source !== "beta" && <Choices plan={plan} />}
        </>
      )}
    </>
  );
}

/** The plan of today, and what is left of it. */
function Current({ plan }: { plan: MyPlan }) {
  return (
    <Card className="flex flex-col items-start gap-5">
      <div>
        <p className="font-heading text-h2">{planWords(plan)}</p>
        {plan.plan_source === "beta" && plan.ends_at && <p>Then you move to the Free plan.</p>}
      </div>
      <MessagesLeft plan={plan} />
    </Card>
  );
}

function Choices({ plan }: { plan: MyPlan }) {
  return (
    <section aria-labelledby="plans" className="flex flex-col gap-4">
      <div>
        <h2 id="plans" className="font-heading text-h2">
          All plans
        </h2>
        <p>You can't buy a plan yet.</p>
      </div>
      <PlanCards current={plan.plan_id} />
    </section>
  );
}
