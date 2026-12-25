import * as z from "zod"; // this way the build leaves out zod's translations, half of the chat worker

export const planIds = ["free", "starter", "growth"] as const;
export const planId = z.enum(planIds);
export type PlanId = z.infer<typeof planId>;

/**
 * What the database function my_plan tells the signed-in owner. The last six are empty until plans can be bought.
 * Dates (`_on`) are days like 2027-01-14, times (`_at`) are full.
 */
export const myPlan = z.object({
  plan_id: z.string(),
  plan_name: z.string(),
  plan_source: z.enum(["default", "subscription", "beta"]),
  used: z.number(),
  msg_limit: z.number(),
  /** The day the count starts again. */
  resets_on: z.string(),
  /** From this day old chats go, because the plan got smaller. Null: no such chats, or our email isn't out yet. */
  chats_go_on: z.string().nullable(),
  /** The plan becomes Free then, and why. Null: it goes on. */
  ends_at: z.string().nullable(),
  ends_because: z.enum(["beta", "cancelled", "unpaid"]).nullable(),
  /** A payment failed and is still open. Also true after the plan became Free because of it. */
  is_unpaid: z.boolean(),
  pays_next_at: z.string().nullable(),
  /** A move to a smaller plan that is waiting for the end of the paid month. */
  next_plan_id: z.string().nullable(),
  next_plan_at: z.string().nullable(),
  /** There was a paid plan at least once, so there are bills to look at. */
  has_bills: z.boolean(),
});
export type MyPlan = z.infer<typeof myPlan>;
