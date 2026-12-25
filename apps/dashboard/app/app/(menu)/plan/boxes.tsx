import type { ChangeResponse } from "@plugreply/shared/schemas/billing";
import type { MyPlan } from "@plugreply/shared/schemas/plan";
import { Button } from "@plugreply/ui/button";
import { Modal } from "@plugreply/ui/modal";
import { type ReactNode, useState } from "react";
import { Problem, usePaymentPage } from "../../../../components/PaymentPage";
import { day, usePlan } from "../../../../components/PlanNotice";
import { leave } from "../../../../lib/leave";
import { ask } from "../../../../lib/send";
import type { Changing } from "./change";
import { rememberPlan } from "./change";
import { chatsAreKept, Differences, type Plan, price } from "./PlanCards";
import { isOver } from "./words";

/** To a bigger plan, also the first one. Says what changes and what it costs, then goes to Dodo's page. */
export function UpBox(props: { plan: MyPlan; from: Plan; to: Plan; close: () => void }) {
  const { plan, from, to } = props;
  const { again } = usePlan();
  const { busy, error, go } = usePaymentPage();
  const hasPaidPlan = plan.plan_source === "subscription";

  async function pay() {
    rememberPlan(plan);
    const path = hasPaidPlan ? "/api/billing/change" : "/api/billing/checkout";
    if (!(await go(path, { planId: to.id }))) again(); // refused: another phone can have been first
  }
  const close = () => {
    if (!busy) props.close();
  };
  return (
    <Modal
      title={`Choose ${to.name}`}
      onClose={close}
      actions={
        <>
          <Button variant="secondary" disabled={busy} onClick={close}>
            Not now
          </Button>
          <Button disabled={busy} onClick={pay}>
            {busy ? "Opening…" : "Continue to payment"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p>
          <span className="font-semibold">{price(to)} a month, with GST.</span> You pay each month
          until you cancel. You can cancel at any time.
        </p>
        {hasPaidPlan && (
          <p>
            Your new month starts today. What is left of your old month is taken off the first
            payment.
          </p>
        )}
        <p className="font-semibold">What changes</p>
        <Differences from={from} to={to} />
        <Problem>{error}</Problem>
      </div>
    </Modal>
  );
}

/** Asks before the plan gets smaller or ends. The big button keeps it. */
function LeaveBox(props: {
  title: string;
  /** What the big button says. */
  stay: string;
  /** What the other one says. */
  go: string;
  path: string;
  body?: unknown;
  done: () => void;
  close: () => void;
  children: ReactNode;
}) {
  const { again } = usePlan();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function change() {
    setBusy(true);
    setError(undefined);
    const { data, error } = await ask<Partial<ChangeResponse>>("POST", props.path, props.body);
    if (data?.url) return leave(data.url); // the plan changed on another phone, and this one costs more
    setBusy(false);
    setError(error);
    if (data) props.done();
    else again(); // it can have worked all the same
  }
  // Once it is on its way, it's too late to stay. The box waits until we know how it went.
  const close = () => {
    if (!busy) props.close();
  };
  return (
    <Modal
      title={props.title}
      onClose={close}
      actions={
        <>
          <Button disabled={busy} onClick={close}>
            {props.stay}
          </Button>
          <Button variant="secondary" disabled={busy} onClick={change}>
            {busy ? "One moment…" : props.go}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {props.children}
        <Problem>{error}</Problem>
      </div>
    </Modal>
  );
}

type Ask = { plan: MyPlan; begin: Changing["begin"]; close: () => void };

/** To a smaller plan at the end of the paid month. Without `to` it is cancelled, and becomes Free. */
export function SmallerBox({
  plan,
  begin,
  close,
  from,
  free,
  to,
}: Ask & { from?: Plan; free?: Plan; to?: Plan }) {
  const next = to ?? free;
  return (
    <LeaveBox
      title={to ? `Move to ${to.name}?` : "Cancel your plan?"}
      stay="Keep my plan"
      go={to ? `Move to ${to.name}` : "Cancel plan"}
      path={to ? "/api/billing/change" : "/api/billing/cancel"}
      body={to && { planId: to.id }}
      done={() => {
        close();
        begin(to ? "smaller" : "ending");
      }}
      close={close}
    >
      <p>
        {`Your ${plan.plan_name} plan stays until ${plan.pays_next_at && !isOver(plan.pays_next_at) ? day(plan.pays_next_at) : "the end of the month you paid for"}. `}
        {to
          ? `Then you move to ${to.name}, for ${price(to)} a month.`
          : "Then you move to the Free plan and pay nothing."}
      </p>
      {from && next && (
        <>
          <p className="font-semibold">What changes then</p>
          <Differences from={from} to={next} />
        </>
      )}
      <WhatStays />
      <OldChats kept={next && chatsAreKept(next)} />
    </LeaveBox>
  );
}

/** A plan whose payment didn't go through ends at once, so that the owner can choose again. */
export function UnpaidBox({ plan, begin, close }: Ask) {
  const stillRuns = plan.plan_source === "subscription";
  return (
    <LeaveBox
      title="Cancel the unpaid plan?"
      stay={stillRuns ? "Keep my plan" : "Not now"}
      go="Cancel plan"
      path="/api/billing/cancel"
      done={() => {
        close();
        begin("closed");
      }}
      close={close}
    >
      {stillRuns ? (
        <>
          <p>{`Your ${plan.plan_name} plan ends now, and you move to the Free plan. Then you can choose a plan again.`}</p>
          <WhatStays />
          <OldChats />
        </>
      ) : (
        <p>You're on the Free plan already, and stay there. Then you can choose a plan again.</p>
      )}
    </LeaveBox>
  );
}

const WhatStays = () => (
  <p>
    <span className="font-semibold">What stays:</span> your bot, everything it has learned, and your
    enquiries. You can't add pages, PDFs or answers while you have more than the smaller plan has
    room for.
  </p>
);

const OldChats = ({ kept = "the smaller plan keeps them" }: { kept?: string }) => (
  <p>
    <span className="font-semibold">What goes:</span>
    {` chats older than ${kept}. We email you first, and keep them for 30 more days after that. You can't download chats, so please copy what you need.`}
  </p>
);
