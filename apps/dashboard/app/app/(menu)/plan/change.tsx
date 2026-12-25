import type { MyPlan } from "@plugreply/shared/schemas/plan";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { day, usePlan } from "../../../../components/PlanNotice";

const lateMs = 2 * 60_000;

type Words = [title: string, text?: string];
/** Dodo knows it already. We do when Dodo's message comes, some seconds later. */
type Change = {
  /** Only my_plan says that it is here: never a click, and never the address. */
  isHere: (plan: MyPlan) => boolean;
  waiting: Words;
  late: Words;
  done: (plan: MyPlan) => Words;
};

const saving = {
  waiting: ["One moment. We're saving your change…"] as Words,
  late: [
    "Your change is saved",
    "It takes longer than usual to show here. You don't need to do it again.",
  ] as Words,
};
export const changes = {
  ending: {
    ...saving,
    isHere: (plan) => plan.ends_because === "cancelled" || plan.plan_source !== "subscription",
    done: () => ["Your plan is cancelled. You won't be charged again."],
  },
  smaller: {
    ...saving,
    isHere: (plan) => plan.next_plan_id !== null,
    done: () => ["Your change is saved"],
  },
  kept: {
    ...saving,
    isHere: (plan) => plan.ends_because !== "cancelled" && plan.next_plan_id === null,
    done: () => ["You keep your plan"],
  },
  /** One that wasn't paid. */
  closed: {
    ...saving,
    isHere: (plan) =>
      !plan.is_unpaid && (plan.plan_source !== "subscription" || plan.ends_because === "cancelled"),
    done: ({ ends_because, ends_at }) =>
      ends_because === "cancelled" && ends_at
        ? [
            "Your payment came after all",
            `So your plan runs until ${day(ends_at)}, and then it ends. To go on with it, choose “Keep my plan”.`,
          ]
        : ["The unpaid plan is cancelled", "You can choose a plan again."],
  },
} satisfies Record<string, Change>;

// The plan before paying waits in this browser. In all its tabs: a payment app can come back in a new one.
const key = "plan-before-paying";
/** Some browsers refuse to keep anything. Paying works without it. */
function stored<T>(use: (storage: Storage) => T): T | undefined {
  try {
    return use(localStorage);
  } catch {}
}
export const rememberPlan = (plan: MyPlan) => stored((all) => all.setItem(key, plan.plan_id));

/** After paying. The address says no more than that the owner was at Dodo. */
function paid(): Change {
  const before = stored((all) => all.getItem(key));
  return {
    isHere: (plan) =>
      plan.plan_source === "subscription" && !plan.is_unpaid && plan.plan_id !== before,
    waiting: [
      "Confirming your payment…",
      "This can take a few minutes, and with UPI sometimes longer. If you didn't pay, nothing changes.",
    ],
    late: [
      "This is taking longer than usual.",
      "Your plan changes by itself as soon as the payment is confirmed. With UPI that can take longer. You don't need to pay again. If you didn't pay, choose the same plan again. If that doesn't work yet, try again in 30 minutes.",
    ],
    done: (plan) => [
      `You're on ${plan.plan_name} now`,
      // Paid in another browser, so this can still be the plan before.
      before
        ? undefined
        : "If you just paid for another plan, it changes by itself as soon as the payment is confirmed.",
    ],
  };
}

type State = "waiting" | "late" | "done" | "refused";

function comeBack(): { change: Change; state: State } | undefined {
  const address = new URLSearchParams(location.search);
  if (!address.has("paid")) return;
  // Dodo's own word for how it went. Good enough for "no", never for "yes".
  const isRefused = ["failed", "expired", "cancelled"].includes(address.get("status") ?? "");
  return { change: paid(), state: isRefused ? "refused" : "waiting" };
}

/** What was changed last, until my_plan shows it. */
export function useChange() {
  const { plan, watch } = usePlan();
  const [now, setNow] = useState(comeBack);
  const isOpen = now?.state === "waiting" || now?.state === "late";
  if (now && isOpen && plan && now.change.isHere(plan)) setNow({ ...now, state: "done" });

  // public/theme.js has already taken the owner's email off the address. What stays lets a refresh wait again.
  const paying = isOpen && location.search !== "";
  useEffect(() => {
    history.replaceState(null, "", location.pathname + (paying ? "?paid=1" : ""));
    if (!paying) stored((all) => all.removeItem(key)); // paid, refused, or back without paying
  }, [paying]);

  const waitsFor = now?.state === "waiting" ? now.change : undefined;
  const onWatch = useEffectEvent(watch);
  useEffect(() => {
    if (!waitsFor) return;
    onWatch(true);
    const timer = setTimeout(() => setNow({ change: waitsFor, state: "late" }), lateMs);
    return () => {
      onWatch(false);
      clearTimeout(timer);
    };
  }, [waitsFor]);

  return {
    now,
    /** Nothing else can be changed meanwhile. */
    isWaiting: !!waitsFor,
    begin: (kind: keyof typeof changes) => setNow({ change: changes[kind], state: "waiting" }),
  };
}
export type Changing = ReturnType<typeof useChange>;

const refused: Words = ["The payment didn't go through", "You can try again."];
const tones = {
  waiting: "border-border bg-surface",
  late: "border-warning bg-warning-tint",
  done: "border-success bg-success-tint",
  refused: "border-error bg-error-tint",
};

/** Says how far the change is. It gets the focus, because the button that made it is gone. */
export function ChangeNote({ now }: { now: NonNullable<Changing["now"]> }) {
  const { plan } = usePlan();
  const { change, state } = now;
  const box = useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: for each new change
  useEffect(() => box.current?.focus(), [change]);
  const words =
    state === "refused" ? refused : state === "done" ? plan && change.done(plan) : change[state];
  const [title, text] = words ?? [];
  return (
    <div
      ref={box}
      role="status"
      tabIndex={-1}
      className={`rounded-lg border p-4 outline-none ${tones[state]}`}
    >
      <p className="font-semibold">{title}</p>
      {text && <p>{text}</p>}
    </div>
  );
}
