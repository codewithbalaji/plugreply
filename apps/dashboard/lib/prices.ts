import type { planFacts } from "@bellreply/shared/plans";
import { env } from "../env";

export const number = (n: number) => n.toLocaleString("en-IN");

/**
 * What a plan costs, on the pages for people without an account. SECOND CURRENCY: when planFacts has one, it is
 * chosen here and nowhere else.
 */
export const priceOf = (plan: (typeof planFacts)[number]) => `₹${number(plan.price)}`;

/** The same setting as canBuy in PlanNotice.tsx, which only code in the browser can call. */
export const plansAreOpen = () => env.NEXT_PUBLIC_CAN_BUY === "yes";
