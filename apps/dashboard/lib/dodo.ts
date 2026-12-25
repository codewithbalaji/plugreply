import { type PaidPlanId, paidPlanId, subscriptionStatus } from "@plugreply/shared/schemas/billing";
import { z } from "zod";

/** One or more, with commas between them. */
const ids = z
  .string()
  .transform((all) => all.split(",").map((id) => id.trim()))
  .refine((all) => all.every(Boolean));
const settings = z
  .object({
    APP_ENV: z.enum(["local", "ci", "dev", "prod"]),
    DODO_API_KEY: z.string().min(1),
    DODO_WEBHOOK_SECRET: z.string().min(1),
    DODO_PRODUCT_STARTER_MONTHLY: ids,
    DODO_PRODUCT_GROWTH_MONTHLY: ids,
    DODO_ENV: z.enum(["test_mode", "live_mode"]),
    /** Account ids with commas between them. */
    BILLING_ACCOUNTS: z.string().default(""),
    /** The stand-in for Dodo (e2e/dodo.mjs). It gives plans away, so never on a server. */
    DODO_API_ORIGIN: z.url().or(z.literal("")).optional(),
  })
  .refine((all) => !all.DODO_API_ORIGIN || ["local", "ci"].includes(all.APP_ENV), {
    path: ["DODO_API_ORIGIN"],
  });
export type DodoSettings = z.infer<typeof settings>;

/** Undefined while something is missing or wrong. Read when a door is used, so all other pages work without them. */
export function dodoSettings(): DodoSettings | undefined {
  const { data, error } = settings.safeParse(process.env);
  if (error) {
    const names = [...new Set(error.issues.map((issue) => issue.path.join(".")))];
    console.warn(JSON.stringify({ event: "dodo_settings", names }));
  }
  return data;
}

/** Dodo is in test mode, where anyone can pay with a public card number, so only named accounts may buy. */
export const mayBuy = (from: DodoSettings, accountId: string) =>
  !!from.DODO_API_ORIGIN ||
  from.BILLING_ACCOUNTS.split(",").some((id) => id.trim().toLowerCase() === accountId);

/** The products of each plan: first the one we sell, then older ones that owners still pay with. */
const products = (from: DodoSettings): Record<PaidPlanId, string[]> => ({
  starter: from.DODO_PRODUCT_STARTER_MONTHLY,
  growth: from.DODO_PRODUCT_GROWTH_MONTHLY,
});
/** Null: a product that isn't one of our plans. */
export const planOf = (from: DodoSettings, productId: string): PaidPlanId | null =>
  paidPlanId.options.find((plan) => products(from)[plan].includes(productId)) ?? null;

/** Dodo refused, or gave no answer that we understand. `code` is Dodo's own, like PENDING_PLAN_CHANGE_EXISTS. */
export class DodoError extends Error {
  override name = "DodoError";
  constructor(
    readonly step: string,
    readonly code: string,
    readonly status?: number,
  ) {
    super(`${step}: ${code}`);
  }
}

/** Dodo's words can repeat an email, so only its code goes on. */
const refusal = z.object({ code: z.string().regex(/^\w{1,80}$/) });
/** Where the owner's browser goes next. */
const page = z.url({ protocol: /^https?$/ });
const time = z.iso.datetime({ offset: true });

const subscription = z.object({
  subscription_id: z.string(),
  customer: z.object({ customer_id: z.string() }),
  product_id: z.string(),
  status: subscriptionStatus,
  cancel_at_next_billing_date: z.boolean(),
  next_billing_date: time,
  created_at: time,
  scheduled_change: z.object({ product_id: z.string(), effective_at: time }).nullish(),
});
export type DodoSubscription = z.infer<typeof subscription>;

/** A payment that waits for the owner. Without a state nobody has started to pay. */
export const isBegun = (status: string | null | undefined) =>
  !status || status === "requires_payment_method" || status === "requires_customer_action";

/** The few calls we need. Each one is tried once and waits at most 8 seconds. Dodo's own package isn't needed. */
export function dodo(from: DodoSettings) {
  const mode = from.DODO_ENV === "live_mode" ? "live" : "test";
  const origin = from.DODO_API_ORIGIN || `https://${mode}.dodopayments.com`;

  async function call<T>(
    step: string,
    method: string,
    path: string,
    answer: z.ZodType<T>,
    body?: unknown,
  ): Promise<T> {
    let response: Response;
    let text: string;
    try {
      response = await fetch(`${origin}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${from.DODO_API_KEY}`,
          ...(body !== undefined && { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: "manual", // the key goes to Dodo and nowhere else
        signal: AbortSignal.timeout(8000),
      });
      text = await response.text();
    } catch {
      throw new DodoError(step, "NO_ANSWER");
    }
    let json: unknown;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      // Refused below: it isn't what we expect.
    }
    if (!response.ok) {
      const code = refusal.safeParse(json).data?.code ?? "REFUSED";
      throw new DodoError(step, code, response.status);
    }
    const { data, success } = answer.safeParse(json);
    if (!success) throw new DodoError(step, "UNEXPECTED_ANSWER", response.status);
    return data;
  }

  const at = (id: string) => `/subscriptions/${encodeURIComponent(id)}`;
  const nothing = z.unknown();
  /** The number of a payment page is the last part of its address. */
  const sessionOf = (pageUrl: string) =>
    `/checkouts/${encodeURIComponent(new URL(pageUrl).pathname.split("/").at(-1) ?? "")}`;

  async function payments(which: Record<string, string>) {
    const answer = z.object({
      items: z.array(
        z.object({
          status: z.string().nullish(),
          created_at: time,
          total_amount: z.number(),
        }),
      ),
    });
    const path = `/payments?${new URLSearchParams(which)}`;
    const { items } = await call("payments", "GET", path, answer);
    // Changing the card gives payments of 0. They say nothing about money.
    return items.filter(({ total_amount }) => total_amount > 0);
  }

  return {
    /** Dodo makes a new one each time. */
    async createCustomer(email: string, name: string): Promise<string> {
      const made = await call(
        "create_customer",
        "POST",
        "/customers",
        z.object({ customer_id: z.string().min(1) }),
        { email, name },
      );
      return made.customer_id;
    },

    /** The page to pay for a first plan. */
    async checkout(ask: {
      customerId: string;
      planId: PaidPlanId;
      paidUrl: string;
      backUrl: string;
    }): Promise<string> {
      const { checkout_url } = await call(
        "checkout",
        "POST",
        "/checkouts",
        z.object({ checkout_url: page }),
        {
          product_cart: [{ product_id: products(from)[ask.planId][0], quantity: 1 }],
          customer: { customer_id: ask.customerId },
          billing_currency: "INR",
          billing_address: { country: "IN" },
          allowed_payment_method_types: ["upi_intent", "credit", "debit"],
          // We give the same page again for 15 minutes, so the last one to get it still has 5.
          session_expires_in_minutes: 20,
          return_url: ask.paidUrl,
          cancel_url: ask.backUrl,
          feature_flags: {
            allow_currency_selection: false,
            allow_discount_code: false,
            allow_customer_editing_email: false,
            allow_customer_editing_name: true,
          },
        },
      );
      return checkout_url;
    },

    /** Whether this payment page can be given again: its time isn't over, and nobody got further than beginning. */
    async isOpen(pageUrl: string): Promise<boolean> {
      const session = z.object({ payment_status: z.string().nullish(), expires_at: time });
      try {
        const page = await call("open_page", "GET", sessionOf(pageUrl), session);
        return isBegun(page.payment_status) && Date.parse(page.expires_at) > Date.now();
      } catch (error) {
        if (error instanceof DodoError && error.code === "NOT_FOUND") return false;
        throw error;
      }
    },

    /** Closes a payment page, so that only the next one can be paid. Fine when it is used or over already. */
    async closePage(pageUrl: string): Promise<void> {
      await call("close_page", "POST", `${sessionOf(pageUrl)}/expire`, nothing).catch(
        (error: unknown) => {
          const isClosed = ["CHECKOUT_SESSION_NOT_OPEN", "NOT_FOUND"];
          if (!(error instanceof DodoError) || !isClosed.includes(error.code)) throw error;
        },
      );
    },

    /** All subscriptions of a customer, also the ended ones. */
    async subscriptionsOf(customerId: string) {
      const some = subscription.pick({ subscription_id: true, status: true, created_at: true });
      const path = `/subscriptions?${new URLSearchParams({ customer_id: customerId, page_size: "100" })}`;
      return (await call("subscriptions", "GET", path, z.object({ items: z.array(some) }))).items;
    },

    /** Whether at least one payment for it ever succeeded. Dodo can call it active before the money came. */
    isPaid: async (id: string): Promise<boolean> =>
      (await payments({ subscription_id: id, status: "succeeded", page_size: "20" })).length > 0,

    /** The payments for it. One that waits for the owner has no state yet. */
    paymentsOf: (id: string) => payments({ subscription_id: id, page_size: "100" }),

    /** The subscription as it is now. */
    subscription: (id: string): Promise<DodoSubscription> =>
      call("subscription", "GET", at(id), subscription),

    /**
     * To a bigger plan. It changes only after the owner has paid on the page: a new month, less what is left of the
     * old one. Null: there was nothing to pay, and it has changed.
     */
    async moveUp(id: string, planId: PaidPlanId, paidUrl: string): Promise<string | null> {
      const { payment_link } = await call(
        "move_up",
        "POST",
        `${at(id)}/change-plan`,
        z.object({ payment_link: page.nullish() }),
        {
          product_id: products(from)[planId][0],
          quantity: 1,
          proration_billing_mode: "prorated_immediately",
          effective_at: "immediately",
          on_payment_failure: "prevent_change",
          collect_via_payment_link: true,
          cancel_older_payment_link: true, // the owner went back and presses again
          cancel_scheduled_change_plan: true,
          return_url: paidUrl,
        },
      );
      return payment_link ?? null;
    },

    /** To a smaller plan, on the next payment date. */
    async moveDown(id: string, planId: PaidPlanId): Promise<void> {
      await call("move_down", "POST", `${at(id)}/change-plan`, nothing, {
        product_id: products(from)[planId][0],
        quantity: 1,
        proration_billing_mode: "full_immediately", // on that day: the smaller plan's whole price
        effective_at: "next_billing_date",
        // Otherwise, when that payment fails, Dodo asks for the bigger plan's price.
        on_payment_failure: "apply_change",
        cancel_scheduled_change_plan: true,
      });
    },

    /** Forgets a planned move to a smaller plan. Fine when there is none any more. */
    async forgetMoveDown(id: string): Promise<void> {
      await call("forget_move_down", "DELETE", `${at(id)}/change-plan/scheduled`, nothing).catch(
        (error: unknown) => {
          if (!(error instanceof DodoError) || error.code !== "SCHEDULED_PLAN_CHANGE_NOT_FOUND")
            throw error;
        },
      );
    },

    /** Whether it ends on the next payment date. */
    async endLater(id: string, cancel_at_next_billing_date: boolean): Promise<void> {
      await call("end_later", "PATCH", at(id), nothing, { cancel_at_next_billing_date });
    },

    async endNow(id: string): Promise<void> {
      await call("end_now", "PATCH", at(id), nothing, { status: "cancelled" });
    },

    /** Dodo's page with the bills and the payment method. Everybody with the address can open it: never log it. */
    async portal(customerId: string, backUrl: string): Promise<string> {
      const path = `/customers/${encodeURIComponent(customerId)}/customer-portal/session`;
      const back = new URLSearchParams({ return_url: backUrl });
      const { link } = await call("portal", "POST", `${path}?${back}`, z.object({ link: page }));
      return link;
    },
  };
}
export type Dodo = ReturnType<typeof dodo>;
