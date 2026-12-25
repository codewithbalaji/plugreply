import * as z from "zod";

/** The plans that cost money. */
export const paidPlanId = z.enum(["starter", "growth"]);
export type PaidPlanId = z.infer<typeof paidPlanId>;

/** POST /api/billing/checkout (no plan yet) and POST /api/billing/change (another plan). */
export const choosePlanRequest = z.strictObject({ planId: paidPlanId });

/** Dodo's page to go to: for paying, or for bills and the payment method (POST /api/billing/portal). */
export type PageResponse = { url: string };
/** Without an address the change is planned for the end of the paid month. */
export type ChangeResponse = { url: string | null };

/** All eight states of a subscription at Dodo. */
export const subscriptionStatus = z.enum([
  "pending",
  "active",
  "past_due",
  "on_hold",
  "paused",
  "cancelled",
  "failed",
  "expired",
]);
export type SubscriptionStatus = z.infer<typeof subscriptionStatus>;
