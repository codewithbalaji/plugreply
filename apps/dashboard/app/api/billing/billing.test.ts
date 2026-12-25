// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { answers as rows } from "../../../test/fake-db";
import { answers, asked, db, hasPlan, me, products, startDodo } from "../../../test/fake-dodo";
import { getUser, problem, startServer } from "../../../test/fake-server";
import { POST as cancel } from "./cancel/route";
import { POST as change } from "./change/route";
import { POST as checkout } from "./checkout/route";
import { POST as keep } from "./keep/route";
import { POST as portal } from "./portal/route";

vi.mock("next/headers", async () => (await import("../../../test/fake-server")).nextHeaders);
vi.mock(
  "@opennextjs/cloudflare",
  async () => (await import("../../../test/fake-server")).cloudflare,
);
vi.mock("@supabase/ssr", async () => (await import("../../../test/fake-server")).ssr);
vi.mock("@plugreply/db/functions", async (original) => ({
  ...(await original<object>()),
  ...(await import("../../../test/fake-dodo")).db,
}));

const doors = { checkout, change, cancel, keep, portal };
type Name = keyof typeof doors;
const press = (name: Name, body: unknown = { planId: "starter" }, origin = "https://app.test") =>
  doors[name](
    new Request(`https://app.test/api/billing/${name}`, {
      method: "POST",
      headers: { Origin: origin },
      body: JSON.stringify(body),
    }),
  );
const ok = async (response: Response) => {
  expect(response.status).toBe(200);
  return await response.json();
};
const sub = "/subscriptions/sub_test_0001";
const everyDoor = Object.keys(doors) as Name[];
const log = vi.spyOn(console, "error").mockImplementation(() => {});
vi.spyOn(console, "warn").mockImplementation(() => {});

let account: { id: string; plan_source: string };
beforeEach(() => {
  startServer();
  startDodo();
  log.mockClear();
  getUser.mockResolvedValue({ data: { user: { id: "owner-a", email: "owner@example.com" } } });
  account = { id: me, plan_source: "default" };
  rows.accounts = () => ({ data: account });
  answers["POST /customers"] = { customer_id: "cus_1", email: "owner@example.com" };
  answers["POST /checkouts"] = { session_id: "cks_1", checkout_url: "https://pay.test/cks_1" };
  answers["POST /customers/cus_test_0001/customer-portal/session"] = {
    link: "https://bills.test/1",
  };
});

test.each(everyDoor)("%s: other websites and signed-out people are refused", async (name) => {
  hasPlan("active");
  expect((await press(name, {}, "https://evil.test")).status).toBe(403);
  getUser.mockResolvedValue({ data: { user: null } });
  expect((await press(name)).status).toBe(401);
  expect(db.billingOf).not.toHaveBeenCalled();
  expect(asked()).toEqual([]);
});

const cantBuy = [403, { code: "CANT_BUY_YET", message: "You can't buy a plan yet." }];

test.each(everyDoor)("%s: without Dodo's key it says so in plain words", async (name) => {
  hasPlan("active");
  vi.stubEnv("DODO_API_KEY", undefined);
  expect(await problem(await press(name))).toEqual(cantBuy);
});

test.each(["checkout", "change"] as const)(
  "%s: only for named accounts, and not during a free offer",
  async (name) => {
    if (name === "change") hasPlan("active");
    account.plan_source = "beta";
    expect(await problem(await press(name))).toEqual(cantBuy);
    account = { id: "33333333-3333-4333-8333-333333333333", plan_source: "default" };
    expect(await problem(await press(name))).toEqual(cantBuy);
    expect(asked()).toEqual([]);
  },
);

test.each(["cancel", "keep", "portal"] as const)(
  "%s: also for somebody who has a plan and isn't named any more",
  async (name) => {
    hasPlan("active-cancel-at-end");
    vi.stubEnv("BILLING_ACCOUNTS", "");
    expect((await press(name)).status).toBe(200);
  },
);

test.each(["checkout", "change"] as const)(
  "%s: takes a plan that costs money, and no more",
  async (name) => {
    for (const body of [{}, { planId: "free" }, { planId: "growth", accountId: "other" }, null]) {
      expect((await press(name, body)).status).toBe(400);
    }
    expect(asked()).toEqual([]);
  },
);

test("the account is the signed-in owner's", async () => {
  await press("checkout");
  expect(db.billingOf).toHaveBeenCalledWith(expect.anything(), { accountId: me });
});

test("a first plan: the customer is made and saved first, then the payment page", async () => {
  expect(await ok(await press("checkout"))).toEqual({ url: "https://pay.test/cks_1" });
  expect(asked()).toEqual([
    ["POST /customers", { email: "owner@example.com", name: "owner@example.com" }],
    [
      "POST /checkouts",
      expect.objectContaining({
        product_cart: [{ product_id: products.starter, quantity: 1 }],
        customer: { customer_id: "cus_1" },
        return_url: "https://app.test/app/plan?paid=1",
      }),
    ],
  ]);
  expect(db.saveCustomer).toHaveBeenCalledWith(expect.anything(), {
    accountId: me,
    customerId: "cus_1",
  });
  expect(db.saveCheckout).toHaveBeenCalledWith(expect.anything(), {
    accountId: me,
    planId: "starter",
    url: "https://pay.test/cks_1",
  });
});

test("when two phones make a customer, the first one saved pays", async () => {
  db.saveCustomer.mockResolvedValue("cus_first");
  await press("checkout");
  expect(asked()[1]?.[1]).toMatchObject({ customer: { customer_id: "cus_first" } });
});

test("a known customer isn't made again", async () => {
  db.billingOf.mockResolvedValue({ customerId: "cus_old", subscription: null, checkout: null });
  await press("checkout", { planId: "growth" });
  expect(asked().map(([call]) => call)).toEqual(["POST /checkouts"]);
  expect(asked()[0]?.[1]).toMatchObject({
    product_cart: [{ product_id: products.growth, quantity: 1 }],
    customer: { customer_id: "cus_old" },
  });
});

test("the same plan gives the open page again, another plan a new one", async () => {
  const checkout = { planId: "starter", url: "https://pay.test/open" };
  db.billingOf.mockResolvedValue({ customerId: "cus_old", subscription: null, checkout });
  expect(await ok(await press("checkout"))).toEqual({ url: "https://pay.test/open" });
  expect(asked()).toEqual([]);
  expect(await ok(await press("checkout", { planId: "growth" }))).toEqual({
    url: "https://pay.test/cks_1",
  });
});

const hasOne = [
  409,
  { code: "HAS_PLAN", message: "You already have a plan. Open Plan and billing again." },
];
test("no second plan: not when one runs here, and not when Dodo knows one", async () => {
  answers["POST /checkouts"] = [409, { code: "CUSTOMER_HAS_EXISTING_SUBSCRIPTION", message: "" }];
  expect(await problem(await press("checkout"))).toEqual(hasOne);
  hasPlan("past-due");
  expect(await problem(await press("checkout"))).toEqual(hasOne);
  expect(db.saveCheckout).not.toHaveBeenCalled();
});

test("up: the owner pays on Dodo's page first", async () => {
  hasPlan("active");
  answers[`POST ${sub}/change-plan`] = { payment_id: "p", payment_link: "https://pay.test/up" };
  expect(await ok(await press("change", { planId: "growth" }))).toEqual({
    url: "https://pay.test/up",
  });
  expect(asked()[1]).toEqual([
    `POST ${sub}/change-plan`,
    {
      product_id: products.growth,
      quantity: 1,
      proration_billing_mode: "prorated_immediately",
      effective_at: "immediately",
      on_payment_failure: "prevent_change",
      collect_via_payment_link: true,
      cancel_older_payment_link: true,
      cancel_scheduled_change_plan: true,
      return_url: "https://app.test/app/plan?paid=1",
    },
  ]);
});

test("up with nothing to pay: our own page waits for the new plan", async () => {
  hasPlan("active");
  expect(await ok(await press("change", { planId: "growth" }))).toEqual({
    url: "https://app.test/app/plan?paid=1",
  });
});

test("down: planned for the next payment date, without a page", async () => {
  hasPlan("active-move-down-planned"); // on Growth
  expect(await ok(await press("change"))).toEqual({ url: null });
  expect(asked()[1]).toEqual([
    `POST ${sub}/change-plan`,
    {
      product_id: products.starter,
      quantity: 1,
      proration_billing_mode: "full_immediately",
      effective_at: "next_billing_date",
      on_payment_failure: "apply_change",
      cancel_scheduled_change_plan: true,
    },
  ]);
});

test.each([
  ["active", "starter", "HAS_PLAN", "You already have this plan."],
  ["active-move-down-planned", "growth", "HAS_PLAN", "Keep my plan"],
  ["active-cancel-at-end", "growth", "PLAN_CLOSED", "Keep my plan"],
  ["past-due", "growth", "PLAN_CLOSED", "Your last payment didn't go through."],
  ["on-hold", "growth", "PLAN_CLOSED", "Your last payment didn't go through."],
  ["expired", "growth", "PLAN_CLOSED", "can't be changed now"],
] as const)("%s to %s is refused, and nothing is sent", async (state, planId, code, words) => {
  hasPlan(state);
  const [status, error] = await problem(await press("change", { planId }));
  expect([status, error.code]).toEqual([409, code]);
  expect(error.message).toContain(words);
  expect(asked()).toHaveLength(1);
});

test.each(["change", "cancel", "keep"] as const)("%s: without a plan it says so", async (name) => {
  const [status, error] = await problem(await press(name));
  expect([status, error.message]).toEqual([
    404,
    "You don't have a paid plan. Open Plan and billing again.",
  ]);
});

const calls = () => asked().slice(1); // the first one asks for the subscription
const removePlanned = [`DELETE ${sub}/change-plan/scheduled`];
const endLater = (yes: boolean) => [`PATCH ${sub}`, { cancel_at_next_billing_date: yes }];

test.each([
  ["active", [endLater(true)]],
  ["active-move-down-planned", [removePlanned, endLater(true)]],
  ["active-cancel-at-end", []],
  ["past-due", [[`PATCH ${sub}`, { status: "cancelled" }]]],
  ["on-hold", [[`PATCH ${sub}`, { status: "cancelled" }]]],
  // "At the end" on one that is over would look like a plan that still runs.
  ["cancelled-at-once", []],
  ["expired", []],
] as const)("cancel, %s", async (state, expected) => {
  hasPlan(state);
  expect(await ok(await press("cancel"))).toEqual({});
  expect(calls()).toEqual(expected);
});

test("cancel looks at Dodo first: somebody who has just paid keeps the paid month", async () => {
  hasPlan("active");
  const billing = await db.billingOf();
  db.billingOf.mockResolvedValue({
    ...billing,
    subscription: { ...billing.subscription, status: "past_due" },
  });
  await press("cancel");
  expect(calls()).toEqual([endLater(true)]);
});

test.each([
  ["active", []],
  ["active-cancel-at-end", [endLater(false)]],
  ["active-move-down-planned", [removePlanned]],
] as const)("keep my plan, %s", async (state, expected) => {
  hasPlan(state);
  expect(await ok(await press("keep"))).toEqual({});
  expect(calls()).toEqual(expected);
});

test("keep: a planned move that is gone already is fine, a plan that has ended isn't", async () => {
  hasPlan("active-move-down-planned");
  answers[removePlanned[0] as string] = [404, { code: "SCHEDULED_PLAN_CHANGE_NOT_FOUND" }];
  expect((await press("keep")).status).toBe(200);
  hasPlan("expired");
  expect(await problem(await press("keep"))).toMatchObject([409, { code: "PLAN_CLOSED" }]);
});

test("bills: Dodo's own page, also after the plan has ended", async () => {
  expect(await problem(await press("portal"))).toMatchObject([404, { code: "NOT_FOUND" }]);
  db.billingOf.mockResolvedValue({
    customerId: "cus_test_0001",
    subscription: null,
    checkout: null,
  });
  expect(await ok(await press("portal"))).toEqual({ url: "https://bills.test/1" });
  expect(asked()).toEqual([
    [
      "POST /customers/cus_test_0001/customer-portal/session?return_url=https%3A%2F%2Fapp.test%2Fapp%2Fplan",
    ],
  ]);
});

test.each([
  ["checkout", "POST /checkouts", "We couldn't open the payment page. Please try again."],
  ["change", `POST ${sub}/change-plan`, "We couldn't open the payment page. Please try again."],
  ["cancel", `PATCH ${sub}`, "That didn't work. Please try again."],
  [
    "portal",
    "POST /customers/cus_test_0001/customer-portal/session",
    "We couldn't open your bills. Please try again.",
  ],
] as const)(
  "%s: when Dodo refuses, plain words for the owner and a code for us",
  async (name, call, message) => {
    if (name !== "checkout") hasPlan("active");
    answers[call] = [422, { code: "SWITCH_IS_OFF", message: "for owner@example.com" }];
    expect(await problem(await press(name, { planId: "growth" }))).toEqual([
      502,
      { code: "PAYMENTS_DOWN", message },
    ]);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0]?.[0]).toContain("SWITCH_IS_OFF");
    expect(log.mock.calls[0]?.[0]).not.toMatch(/example\.com|dodo-key|pay\.test/);
  },
);

test("a change that is being paid already isn't asked for twice", async () => {
  hasPlan("active");
  answers[`POST ${sub}/change-plan`] = [409, { code: "PLAN_CHANGE_PAYMENT_IN_PROGRESS" }];
  const [status, error] = await problem(await press("change", { planId: "growth" }));
  expect([status, error.code]).toEqual([409, "PLAN_CLOSED"]);
  expect(error.message).toContain("already on its way");
});
