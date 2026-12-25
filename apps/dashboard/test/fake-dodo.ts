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
};

type State =
  | "pending"
  | "active"
  | "active-cancel-at-end"
  | "active-move-down-planned"
  | "past-due"
  | "on-hold"
  | "cancelled-at-once"
  | "expired";
/** What Dodo answers and sends in this state (e2e/fixtures/dodo). */
export const recorded = (state: State) =>
  JSON.parse(
    // From the root: vitest runs only there.
    readFileSync(`e2e/fixtures/dodo/${state}.json`, "utf8"),
  ) as { subscription: Record<string, unknown>; message: { type: string; data: object } };

/** What Dodo answers to "GET /subscriptions/sub_test_0001": a body, or [status, body]. None: it doesn't answer. */
export const answers: Record<string, unknown> = {};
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
  db.saveCheckout.mockReset().mockResolvedValue(undefined);
  db.applyBillingEvent
    .mockReset()
    .mockResolvedValue({ result: "applied", twoSubscriptions: false });
  db.alertsToQueue.mockReset().mockResolvedValue([]);

  for (const name of Object.keys(answers)) delete answers[name];
  fetched.mockReset().mockImplementation(async (url: string, init: RequestInit) => {
    const name = `${init.method} ${new URL(url).pathname}`;
    if (!(name in answers)) throw new TypeError("fetch failed: owner@example.com");
    const answer = answers[name];
    const [status, body] = Array.isArray(answer) ? answer : [200, answer];
    return new Response(status === 204 ? null : JSON.stringify(body), { status });
  });
  vi.stubGlobal("fetch", fetched);
}

/** The account has this subscription, here and at Dodo. */
export function hasPlan(state: State) {
  const { subscription } = recorded(state);
  const id = subscription.subscription_id as string;
  db.billingOf.mockResolvedValue({
    customerId: "cus_test_0001",
    // Ours may be old. The doors ask Dodo, so nothing here but the id counts.
    subscription: { id, planId: "free", status: "active", cancelAtEnd: false, nextPlanId: null },
    checkout: null,
  });
  answers[`GET /subscriptions/${id}`] = subscription;
  answers[`PATCH /subscriptions/${id}`] = subscription;
  answers[`DELETE /subscriptions/${id}/change-plan/scheduled`] = [204];
  answers[`POST /subscriptions/${id}/change-plan`] = {};
}
