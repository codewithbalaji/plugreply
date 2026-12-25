import { readFileSync } from "node:fs";
import { vi } from "vitest";

export const secret = `whsec_${Buffer.from("only-for-tests-0123456789").toString("base64")}`;
export const me = "11111111-1111-4111-8111-111111111111";
export const products = {
  starter: "pdt_0NupWYwUHWYoilcXirpqY",
  growth: "pdt_0NupWZ029ifZ4jJBMswYJ",
};

/** The functions of the database, each with an answer that a test can change. */
export const db = {
  billingOf: vi.fn(),
  saveCustomer: vi.fn(),
  saveCheckout: vi.fn(),
  applyBillingEvent: vi.fn(),
  alertsToQueue: vi.fn(),
  deleteAccount: vi.fn(),
};

const day = "2027-02-10T06:30:00.021294Z";
/** What the tests count on. The rest is as in the files, which change when we record more from Dodo. */
const states = {
  active: { status: "active" },
  "active-cancel-at-end": { status: "active", cancel_at_next_billing_date: true },
  "active-move-down-planned": {
    status: "active",
    product_id: products.growth,
    scheduled_change: { product_id: products.starter, effective_at: day },
  },
  "past-due": { status: "past_due" },
  "on-hold": { status: "on_hold" },
  "cancelled-at-once": { status: "cancelled" },
  expired: { status: "expired" },
  failed: { status: "failed" },
  pending: { status: "pending" },
};
type State = keyof typeof states;
/** What Dodo answers and sends in this state (e2e/fixtures/dodo). */
export function recorded(state: State) {
  // From the root: vitest runs only there.
  const { subscription, message } = JSON.parse(
    readFileSync(`e2e/fixtures/dodo/${state}.json`, "utf8"),
  );
  const fixed = {
    subscription_id: "sub_test_0001",
    product_id: products.starter,
    cancel_at_next_billing_date: false,
    next_billing_date: day,
    created_at: "2027-01-10T06:30:00.084810Z",
    scheduled_change: null as { product_id: string; effective_at: string } | null,
    ...states[state],
  };
  const customer = { customer_id: "cus_test_0001", name: "Test Shop", email: "owner@example.com" };
  return {
    subscription: { ...subscription, ...fixed, customer },
    message: { ...message, data: { ...message.data, ...fixed, customer } },
  };
}

/** What Dodo answers to "GET /subscriptions/sub_test_0001": a body, or [status, body]. None: it doesn't answer. */
export const answers: Record<string, unknown> = {};
/** The payments of one subscription, where "GET /payments" isn't right for all. */
export const paymentsOf: Record<string, object[]> = {};
const fetched = vi.fn();
/** Every call to Dodo, in order: "PATCH /subscriptions/sub_1" and its body. */
export const asked = () =>
  fetched.mock.calls.map(([url, init]) => {
    const { pathname, search } = new URL(url);
    const call = `${init.method} ${pathname}${search}`;
    return init.body ? [call, JSON.parse(init.body)] : [call];
  });
export const requests = () => fetched.mock.calls as [string, RequestInit][];

/** Dodo is set up, this account may buy, and it has no plan yet. */
export function startDodo() {
  const settings = {
    APP_ENV: "dev",
    DODO_API_KEY: "dodo-key-only-for-tests",
    DODO_WEBHOOK_SECRET: secret,
    DODO_PRODUCT_STARTER_MONTHLY: products.starter,
    DODO_PRODUCT_GROWTH_MONTHLY: products.growth,
    DODO_ENV: "test_mode",
    BILLING_ACCOUNTS: `22222222-2222-4222-8222-222222222222, ${me}`,
    DODO_API_ORIGIN: undefined,
  };
  for (const [name, value] of Object.entries(settings)) vi.stubEnv(name, value);

  db.billingOf
    .mockReset()
    .mockResolvedValue({ customerId: null, subscription: null, checkout: null });
  db.saveCustomer.mockReset().mockImplementation(async (_, { customerId }) => customerId);
  db.saveCheckout.mockReset().mockImplementation(async (_, { url }) => url);
  db.applyBillingEvent
    .mockReset()
    .mockResolvedValue({ result: "applied", twoSubscriptions: false, accountDeleted: false });
  db.alertsToQueue.mockReset().mockResolvedValue([]);
  db.deleteAccount.mockReset().mockResolvedValue("2027-01-01T10:00:00+00:00");

  for (const name of Object.keys(answers)) delete answers[name];
  for (const id of Object.keys(paymentsOf)) delete paymentsOf[id];
  answers["GET /subscriptions"] = { items: [] };
  fetched.mockReset().mockImplementation(async (url: string, init: RequestInit) => {
    const name = `${init.method} ${new URL(url).pathname}`;
    if (!(name in answers)) throw new TypeError("fetch failed: owner@example.com");
    const answer = answers[name];
    let [status, body] = Array.isArray(answer) ? answer : [200, answer];
    if (name === "GET /payments" && body.items) {
      const id = new URL(url).searchParams.get("subscription_id") ?? "";
      const items = (paymentsOf[id] ?? body.items).map((one: object) => ({
        total_amount: 99_900,
        ...one,
      }));
      body = { items };
    }
    return new Response(status === 204 ? null : JSON.stringify(body), { status });
  });
  vi.stubGlobal("fetch", fetched);
}

/** This subscription is at Dodo, and its money came. */
export function atDodo(state: State, more: object = {}) {
  const subscription = { ...recorded(state).subscription, ...more };
  answers[`GET /subscriptions/${subscription.subscription_id}`] = subscription;
  answers["GET /subscriptions"] = { items: [subscription] };
  answers["GET /payments"] = {
    items: [
      { subscription_id: subscription.subscription_id, status: "succeeded", created_at: day },
    ],
  };
  return subscription;
}

/** The account has this subscription, here and at Dodo. */
export function hasPlan(state: State) {
  const subscription = atDodo(state);
  const id = subscription.subscription_id;
  db.billingOf.mockResolvedValue({
    customerId: "cus_test_0001",
    // Ours may be old. The doors ask Dodo, so nothing here but the id counts.
    subscription: {
      id,
      planId: "free",
      status: "active",
      cancelAtEnd: false,
      nextPlanId: null,
      isPaid: true,
    },
    checkout: null,
  });
  answers[`PATCH /subscriptions/${id}`] = subscription;
  answers[`DELETE /subscriptions/${id}/change-plan/scheduled`] = [204];
  answers[`POST /subscriptions/${id}/change-plan`] = {};
}
