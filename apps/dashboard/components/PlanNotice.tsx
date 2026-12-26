"use client";

import { type MyPlan, myPlan } from "@bellreply/shared/schemas/plan";
import { buttonClass } from "@bellreply/ui/button";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
} from "react";
import { env } from "../env";
import { supabase } from "../lib/supabase";
import { useUntil } from "../lib/until";
import { ContactLink } from "./ContactLink";
import { BillsButton } from "./PaymentPage";

const refreshMs = 60_000;
const betaWarningMs = 7 * 24 * 60 * 60_000;

async function read(): Promise<MyPlan> {
  const { data, error } = await supabase()
    .rpc("my_plan")
    .abortSignal(AbortSignal.timeout(20_000))
    .single();
  if (error) throw error;
  return myPlan.parse(data);
}

type Plan = {
  plan?: MyPlan;
  /** Couldn't load, and there is nothing older to show. */
  failed: boolean;
  again: () => void;
  /** While it is on, the plan is loaded every few seconds: a change is on its way. */
  watch: (on: boolean) => void;
};
const PlanContext = createContext<Plan>({ failed: false, again: () => {}, watch: () => {} });

/** The owner's plan and the messages left. Empty until it has loaded, and outside the menu. */
export const usePlan = () => useContext(PlanContext);

/**
 * Loads the plan once for all screens of the menu, not at each click. Again every minute while somebody looks, and
 * when they come back to the tab: visitors use up messages meanwhile.
 */
export function PlanProvider({ children }: { children: ReactNode }) {
  const watching = useRef(false);
  const { data, failed, again } = useUntil("", read, () => !watching.current);
  const watch = (on: boolean) => {
    watching.current = on;
    if (on && data) again(); // without data it is loading right now
  };
  const refresh = useEffectEvent(() => {
    if (!document.hidden) again();
  });
  useEffect(() => {
    const look = () => refresh();
    const timer = setInterval(look, refreshMs);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, []);
  return <PlanContext value={{ plan: data, failed, again, watch }}>{children}</PlanContext>;
}

/** 14 Jan, with the year when it is far away. In India, like the dates in our emails. */
export function day(at: string) {
  const isFar = Math.abs(Date.parse(at) - Date.now()) > 300 * 24 * 60 * 60_000;
  return new Date(at).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    ...(isFar && { year: "numeric" }),
    timeZone: "Asia/Kolkata",
  });
}

/** 2,000 */
export const amount = (n: number) => n.toLocaleString("en-IN");

type Notice = { tone: "error" | "warning"; title: string; text: string; asksForContact?: true };

/** The one thing about the plan that the owner should know now. The most urgent comes first. */
export function noticeOf(plan: MyPlan): Notice | undefined {
  const { used, msg_limit: limit } = plan;
  if (plan.is_unpaid) {
    return {
      tone: "error",
      title: "Your payment didn't go through",
      text: !plan.ends_at
        ? `You're on the ${plan.plan_name} plan now.`
        : Date.parse(plan.ends_at) > Date.now()
          ? `Your plan stays until ${day(plan.ends_at)}.`
          : "Your plan has ended. You move to the Free plan within a day.",
    };
  }
  if (used >= limit) {
    return {
      tone: "error",
      title: "This month's messages are used up",
      text: `Your bot can't answer until ${day(plan.resets_on)}.`,
      asksForContact: true,
    };
  }
  if (plan.chats_go_on) {
    return {
      tone: "warning",
      // Not "your plan is smaller": from Growth to Free and then up to Starter, this comes too.
      title: "Some of your old chats will be deleted",
      text: `Chats that are older than your plan keeps will be deleted from ${day(plan.chats_go_on)}. You can't download chats, so please copy what you need before then. Your enquiries stay.`,
    };
  }
  // Still there in the hours between the end and the night that moves the account.
  if (
    plan.ends_because === "beta" &&
    plan.ends_at &&
    Date.parse(plan.ends_at) - Date.now() <= betaWarningMs
  ) {
    return {
      tone: "warning",
      title: `Your free ${plan.plan_name} plan ends on ${day(plan.ends_at)}`,
      text: "After that you're on the Free plan. Your bot keeps what it has learned.",
    };
  }
  if (used * 5 >= limit * 4) {
    return {
      tone: "warning",
      title: "You're running low on messages",
      text: `${amount(limit - used)} of ${amount(limit)} left this month. New messages on ${day(plan.resets_on)}.`,
    };
  }
}

const tones = {
  error: "border-error bg-error-tint",
  warning: "border-warning bg-warning-tint",
};

/** At most one banner, on top of every screen of the menu. */
export function PlanNotice() {
  const { plan } = usePlan();
  const here = usePathname();
  const notice = plan && noticeOf(plan);
  if (!notice) return null;
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4 ${tones[notice.tone]}`}
    >
      <div>
        {/* Only the title is read out by itself: the text has a count that changes every minute. */}
        <p role="status" className="font-semibold">
          {notice.title}
        </p>
        <p>
          {notice.text}
          {notice.asksForContact && (
            <>
              {" "}
              Visitors see your contact buttons, if you added{" "}
              <Link
                href="/app/bot/rules"
                className="inline-flex min-h-12 items-center rounded-md font-semibold underline outline-none focus-visible:shadow-focus"
              >
                a WhatsApp number or email
              </Link>
              .
            </>
          )}
        </p>
      </div>
      {here !== "/app/plan" &&
        (plan.is_unpaid ? <BillsButton>Update payment</BillsButton> : <SeePlans />)}
    </div>
  );
}

/** A setting of the build. While nobody can buy, a button that offers a plan would lead nowhere. */
export const canBuy = () => env.NEXT_PUBLIC_CAN_BUY === "yes";

/** Stands where a way to the plans would be. On the red of a banner the link's own colour is too weak to read. */
export const PlansNotOpen = () => (
  <p className="[&_a]:text-ink">
    Paid plans aren't open yet. Need more? Write to us: <ContactLink />
  </p>
);

/** Stands next to each "Your plan is full". */
export function SeePlans() {
  if (!canBuy()) return <PlansNotOpen />;
  return (
    <Link href="/app/plan" className={`${buttonClass({ variant: "secondary" })} self-start`}>
      See plans
    </Link>
  );
}

/** How many there are. After a move to a smaller plan that can be more than it has room for. */
export const inPlan = (used: number, max: number, what: "pages" | "PDFs" | "answers") =>
  used > max
    ? `You have ${amount(used)} ${what}, and your plan has room for ${amount(max)}. Your bot keeps what it has learned.`
    : `${amount(used)} of the ${amount(max)} ${what} in your plan`;

/** Why no new one can be added, with the way out. */
export function PlanIsFull(props: { used: number; max: number; one: string; many: string }) {
  const { used, max, one, many } = props;
  return used > max
    ? `Your plan is full. You can add a new one when you have fewer than ${amount(max)} ${many}.`
    : `Your plan is full. Remove ${one} to add a new one.`;
}
