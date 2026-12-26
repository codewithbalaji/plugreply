"use client";

import type { MyPlan } from "@plugreply/shared/schemas/plan";
import { Button } from "@plugreply/ui/button";
import { Card } from "@plugreply/ui/card";
import { type ReactNode, useState } from "react";
import { BillsButton, Problem } from "../../../../components/PaymentPage";
import { canBuy, day, PlansNotOpen, usePlan } from "../../../../components/PlanNotice";
import { send } from "../../../../lib/send";
import { SmallerBox, UnpaidBox, UpBox } from "./boxes";
import { ChangeNote, type Changing, useChange } from "./change";
import { MessagesLeft } from "./MessagesLeft";
import { type Plan, PlanCards, usePlans } from "./PlanCards";
import { isConfirming, isOver, planWords } from "./words";

export default function PlanAndBilling() {
  const { plan, failed, again } = usePlan();
  const changing = useChange();
  return (
    <>
      <h1 className="font-heading text-h1">Plan and billing</h1>
      {changing.now && <ChangeNote now={changing.now} />}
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
      {plan?.plan_source === "beta" && (
        <>
          <Current plan={plan}>{plan.ends_at && <p>Then you move to the Free plan.</p>}</Current>
          {!canBuy() && <PlansNotOpen />}
          {plan.has_bills && <Bills />}
        </>
      )}
      {plan && plan.plan_source !== "beta" && <Changeable plan={plan} changing={changing} />}
    </>
  );
}

/** The plan of today, what comes next, and what is left of it. */
function Current({ plan, children }: { plan: MyPlan; children?: ReactNode }) {
  const isBeta = plan.plan_source === "beta";
  return (
    <Card className="flex flex-col items-start gap-5">
      <div className="flex flex-col items-start gap-3">
        <p className="font-heading text-h2">
          {isBeta ? planWords(plan) : `You're on the ${plan.plan_name} plan`}
        </p>
        {children}
      </div>
      <MessagesLeft plan={plan} />
    </Card>
  );
}

type Props = { plan: MyPlan; changing: Changing };

/** Everybody's plan but one that is free as an offer. */
function Changeable({ plan, changing }: Props) {
  const plans = usePlans();
  // As it was when it opened: the plan is loaded again behind it, and the box must not turn into another one.
  const [box, setBox] = useState<{ plan: MyPlan; from?: Plan; to?: Plan }>();
  const close = () => setBox(undefined);

  const { data: all = [] } = plans;
  const from = all.find(({ id }) => id === plan.plan_id);
  const free = all.find(({ price_inr_paise }) => price_inr_paise === 0);
  const next = all.find(({ id }) => id === plan.next_plan_id);
  const isEnding = plan.ends_because === "cancelled";
  const canChange =
    !changing.isWaiting && !plan.is_unpaid && !isEnding && !isConfirming(plan.pays_next_at);
  const isPaid = plan.plan_source === "subscription";

  const isUp = (from: Plan, to: Plan) => to.price_inr_paise > from.price_inr_paise;
  function action(to: Plan) {
    if (to === next && plan.next_plan_at && !isOver(plan.next_plan_at))
      return <p>{`Starts on ${day(plan.next_plan_at)}`}</p>;
    if (!canBuy() || !canChange || !from || to === from || to === next) return null;
    return (
      <Button
        variant={isUp(from, to) ? "primary" : "secondary"}
        className="mt-auto w-full"
        onClick={() => setBox({ plan, from, to })}
      >{`Choose ${to.name}`}</Button>
    );
  }

  return (
    <>
      <Current plan={plan}>
        <ComesNext plan={plan} nextName={next?.name} changing={changing} />
      </Current>
      <section aria-labelledby="plans" className="flex flex-col gap-4">
        <div>
          <h2 id="plans" className="font-heading text-h2">
            All plans
          </h2>
          {canBuy() ? <p>{aboutChoosing(plan)}</p> : <PlansNotOpen />}
        </div>
        <PlanCards plans={plans} current={plan.plan_id} action={action} />
      </section>
      {plan.has_bills && (
        <Bills>
          {isPaid && canChange && (
            <Button variant="ghost" onClick={() => setBox({ plan, from })}>
              Cancel plan
            </Button>
          )}
        </Bills>
      )}
      {box?.from && box.to && isUp(box.from, box.to) ? (
        <UpBox plan={box.plan} from={box.from} to={box.to} close={close} />
      ) : (
        box && (
          <SmallerBox
            plan={box.plan}
            from={box.from}
            free={free}
            to={box.to === free ? undefined : box.to}
            begin={changing.begin}
            close={close}
          />
        )
      )}
    </>
  );
}

function aboutChoosing(plan: MyPlan) {
  if (plan.is_unpaid)
    return "To choose another plan, update your payment or cancel the unpaid plan first.";
  if (isOver(plan.ends_at)) return "You can choose a plan again when you're on the Free plan.";
  if (plan.ends_because === "cancelled")
    return "Your plan is about to end. To change it, choose “Keep my plan” first.";
  if (isConfirming(plan.pays_next_at))
    return "You can change or cancel your plan when your payment is confirmed.";
  return "Prices are with GST. You can cancel at any time.";
}

/** Also after a paid plan has ended. */
const Bills = ({ children }: { children?: ReactNode }) => (
  <Card className="flex flex-col items-start gap-4">
    <p>
      Your bills and how you pay are on the page of Dodo Payments. You pay us through them, in
      rupees, also when their page shows dollars.
    </p>
    <BillsButton variant="secondary">Bills and payment method</BillsButton>
    {children}
  </Card>
);

/** The next payment, or that the plan ends, gets smaller or isn't paid, with the way out. */
function ComesNext({ plan, nextName, changing }: Props & { nextName?: string }) {
  const [asking, setAsking] = useState(false);
  if (plan.is_unpaid) {
    return (
      <>
        <p>
          {plan.plan_source === "subscription"
            ? "Update your payment to keep your plan."
            : "Update your payment to get your plan back."}{" "}
          Paid already? It can take a few minutes to show here.
        </p>
        <div className="flex flex-wrap gap-3">
          <BillsButton>Update payment</BillsButton>
          {!changing.isWaiting && (
            <Button variant="secondary" onClick={() => setAsking(true)}>
              Cancel it and choose again
            </Button>
          )}
        </div>
        {asking && <UnpaidBox plan={plan} begin={changing.begin} close={() => setAsking(false)} />}
      </>
    );
  }
  if (plan.ends_because === "cancelled" && isOver(plan.ends_at)) {
    return <p>Your plan has ended. You move to the Free plan within a day.</p>;
  }
  if (plan.ends_because === "cancelled") {
    return (
      <>
        <div>
          <p className="font-semibold">
            {plan.ends_at ? `Your plan ends on ${day(plan.ends_at)}` : "Your plan ends soon"}
          </p>
          <p>Then you move to the Free plan. Your bot keeps what it has learned.</p>
        </div>
        <Keep changing={changing} />
      </>
    );
  }
  if (isConfirming(plan.pays_next_at)) {
    return <p>Your payment is being confirmed. With UPI this can take 2 to 3 days.</p>;
  }
  if (isOver(plan.pays_next_at)) return <p>We haven't heard about your last payment yet.</p>;
  if (plan.next_plan_at) {
    return (
      <>
        <p className="font-semibold">
          {`Your plan becomes ${nextName ?? "smaller"} on ${day(plan.next_plan_at)}`}
        </p>
        <Keep changing={changing} />
      </>
    );
  }
  return plan.pays_next_at && <p>{`Next payment on ${day(plan.pays_next_at)}`}</p>;
}

/** Undoes a planned end or a planned move to a smaller plan. */
function Keep({ changing }: { changing: Changing }) {
  const { again } = usePlan();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (changing.isWaiting) return null;

  async function keep() {
    setBusy(true);
    const error = await send("POST", "/api/billing/keep");
    setBusy(false);
    setError(error);
    if (error)
      again(); // it can have worked all the same, or the plan has ended
    else changing.begin("kept");
  }
  return (
    <>
      <Button disabled={busy} onClick={keep}>
        {busy ? "One moment…" : "Keep my plan"}
      </Button>
      <Problem>{error}</Problem>
    </>
  );
}
