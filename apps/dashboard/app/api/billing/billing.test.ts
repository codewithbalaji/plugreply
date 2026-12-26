// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { answers as rows } from "../../../test/fake-db";
import {
  answers,
  asked,
  atDodo,
  db,
  hasPlan,
  me,
  products,
  recorded,
  startDodo,
} from "../../../test/fake-dodo";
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
vi.mock("@bellreply/db/functions", async (original) => ({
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
const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

let account: { id: string; name: string; plan_source: string; let_in_at: string | null };
beforeEach(() => {
  startServer();
  startDodo();
  log.mockClear();
  getUser.mockResolvedValue({ data: { user: { id: "owner-a", email: "owner@example.com" } } });
  account = { id: me, name: "", plan_source: "default", let_in_at: "2027-01-01T06:00:00+00:00" };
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

test.each(everyDoor)("%s: an owner whom we haven't let in buys nothing", async (name) => {
  hasPlan("active");
  account.let_in_at = null;
  const response = await press(name);
  if (name !== "checkout" && name !== "change") {
    expect(response.status).toBe(200); // whoever has a plan can always end it
    return;
  }
  expect(await problem(response)).toMatchObject([403, { code: "WAITING" }]);
  expect(asked()).toEqual([]);
});

test.each(everyDoor)("%s: without Dodo's key it says so in plain words", async (name) => {
  hasPlan("active");
  vi.stubEnv("DODO_API_KEY", undefined);
  const buying = name === "checkout" || name === "change";
  // Somebody who pays already never reads that they can't buy.
  const message = "That doesn't work right now. Please try again later.";
  expect(await problem(await press(name))).toEqual(
    buying ? cantBuy : [502, { code: "PAYMENTS_DOWN", message }],
  );
});

test("on production, without any of Dodo's settings, nobody can buy", async () => {
  vi.stubEnv("APP_ENV", "prod");
  for (const name of Object.keys(process.env)) {
    if (/^DODO_|^BILLING_ACCOUNTS$/.test(name)) vi.stubEnv(name, undefined);
  }
  expect(await problem(await press("checkout"))).toEqual(cantBuy);
  expect(asked()).toEqual([]);
});

test.each(["checkout", "change"] as const)(
  "%s: only for named accounts, and not during a free offer",
  async (name) => {
    if (name === "change") hasPlan("active");
    account.plan_source = "beta";
    expect(await problem(await press(name))).toEqual(cantBuy);
    account = { ...account, id: "33333333-3333-4333-8333-333333333333", plan_source: "default" };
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
    replaces: null,
  });
});

test("when two phones make a customer, the first one saved pays", async () => {
  db.saveCustomer.mockResolvedValue("cus_first");
  await press("checkout");
  expect(asked()[1]?.[1]).toMatchObject({ customer: { customer_id: "cus_first" } });
});

test("the bill gets the owner's name when we have one", async () => {
  account.name = " Asha Rao ";
  await press("checkout");
  expect(asked()[0]?.[1]).toEqual({ email: "owner@example.com", name: "Asha Rao" });
});

test("a known customer isn't made again", async () => {
  db.billingOf.mockResolvedValue({ customerId: "cus_old", subscription: null, checkout: null });
  await press("checkout", { planId: "growth" });
  expect(asked().map(([call]) => call)).toEqual([
    "GET /subscriptions?customer_id=cus_old&page_size=100",
    "POST /checkouts",
  ]);
  expect(asked()[1]?.[1]).toMatchObject({
    product_cart: [{ product_id: products.growth, quantity: 1 }],
    customer: { customer_id: "cus_old" },
  });
});

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const open = "https://pay.test/session/cks_open";
/** The database knows a page, and Dodo says this about it. */
function hasPage(planId = "starter", session: unknown = {}, openedAt = ago(5)) {
  db.billingOf.mockResolvedValue({
    customerId: "cus_old",
    subscription: null,
    checkout: { planId, url: open, openedAt },
  });
  answers["GET /checkouts/cks_open"] = Array.isArray(session)
    ? session
    : { payment_id: null, payment_status: null, expires_at: ago(-10), ...(session as object) };
  answers[close] = [409, { code: "CHECKOUT_SESSION_NOT_OPEN" }];
}
const close = "POST /checkouts/cks_open/expire";
const look = "GET /subscriptions?customer_id=cus_old&page_size=100";
const newPage = { url: "https://pay.test/cks_1" };
const names = () => asked().map(([call]) => call);
const opened = () => names().includes("POST /checkouts");

test.each([null, "requires_payment_method", "requires_customer_action"])(
  "the same plan gives the open page again (%s)",
  async (payment_status) => {
    hasPage("starter", { payment_status });
    expect(await ok(await press("checkout"))).toEqual({ url: open });
    expect(names()).toEqual(["GET /checkouts/cks_open", look]);
  },
);

test("somebody who began to pay and went back gets the same page, and not a second one", async () => {
  hasPage();
  atDodo("pending", { created_at: ago(2) });
  for (const items of [[{ status: null, created_at: ago(2) }], []]) {
    answers["GET /payments"] = { items };
    expect(await ok(await press("checkout"))).toEqual({ url: open });
  }
  // Another plan would be a second page, so that has to wait.
  const [status, error] = await problem(await press("checkout", { planId: "growth" }));
  expect([status, error.code]).toEqual([409, "HAS_PLAN"]);
  expect(names().filter((call) => /^(POST|PATCH)/.test(String(call)))).toEqual([close]);
});

test("the open page isn't given when another plan is paid or on its way", async () => {
  hasPage();
  atDodo("active");
  expect((await press("checkout")).status).toBe(409);
  answers["GET /payments"] = { items: [{ status: "processing", created_at: ago(1) }] };
  expect((await press("checkout")).status).toBe(409);
});

test.each([
  ["another plan", "growth", ago(5)],
  ["the same plan after 15 minutes", "starter", ago(16)],
])(
  "%s: first the old page is closed, then we look, then a new one is made",
  async (_, planId, at) => {
    hasPage(planId, {}, at);
    answers[close] = {};
    expect(await ok(await press("checkout"))).toEqual(newPage);
    expect(names()).toEqual([close, look, "POST /checkouts"]);
    expect(db.saveCheckout.mock.lastCall?.[1]).toMatchObject({ replaces: open });
  },
);

test("what is paid on the old page until it closes is seen", async () => {
  hasPage("growth");
  const list = { items: [recorded("active").subscription] };
  answers["GET /payments"] = { items: [{ status: "succeeded", created_at: ago(0) }] };
  // Paid at the last moment: the page can't be closed any more, and only then the subscription is there.
  Object.defineProperty(answers, close, {
    configurable: true,
    enumerable: true,
    get() {
      answers["GET /subscriptions"] = list;
      return [409, { code: "CHECKOUT_SESSION_NOT_OPEN" }];
    },
  });
  expect((await press("checkout")).status).toBe(409);
  expect(opened()).toBe(false);
});

test.each([
  ["closed", () => Object.assign(answers, { [close]: [500, { code: "BROKEN" }] }), "growth"],
  ["looked at", () => delete answers["GET /checkouts/cks_open"], "starter"],
] as const)("when the old page can't be %s, no second one is made", async (_, breakIt, planId) => {
  hasPage(planId);
  breakIt();
  expect(await problem(await press("checkout"))).toEqual([
    502,
    { code: "PAYMENTS_DOWN", message: "We couldn't open the payment page. Please try again." },
  ]);
  expect(opened()).toBe(false);
});

test.each([
  ["paid", { payment_status: "succeeded" }],
  ["refused", { payment_status: "failed" }],
  ["being paid", { payment_status: "processing" }],
  ["over", { expires_at: ago(1) }],
  ["unknown to Dodo", [404, { code: "NOT_FOUND" }]],
])("a page that is %s isn't given again", async (_, session) => {
  hasPage("starter", session);
  expect(await ok(await press("checkout"))).toEqual(newPage);
  expect(db.saveCheckout.mock.lastCall?.[1]).toMatchObject({
    url: newPage.url,
    replaces: open,
  });
});

test("two presses at the same moment get the one page that was saved first", async () => {
  db.saveCheckout.mockResolvedValue("https://pay.test/first");
  expect(await ok(await press("checkout"))).toEqual({ url: "https://pay.test/first" });
});

test("no second plan: not when one runs here, and not when Dodo refuses it", async () => {
  const message = "You already have a plan. Open Plan and billing again.";
  const hasOne = [409, { code: "HAS_PLAN", message }];
  answers["POST /checkouts"] = [400, { code: "CUSTOMER_HAS_EXISTING_SUBSCRIPTION", message: "" }];
  expect(await problem(await press("checkout"))).toEqual(hasOne);
  hasPlan("past-due");
  expect(await problem(await press("checkout"))).toEqual(hasOne);
  expect(db.saveCheckout).not.toHaveBeenCalled();
});

/** Known here and at Dodo, but as far as we know no payment succeeded. */
function neverPaid(
  state: Parameters<typeof hasPlan>[0],
  status: string | null = "failed",
  at = ago(1),
) {
  hasPlan(state);
  db.billingOf.mockResolvedValue({
    customerId: "cus_test_0001",
    subscription: { id: "sub_test_0001", isPaid: false },
    checkout: null,
  });
  answers["GET /payments"] = { items: [{ status, created_at: at }] };
}

test.each(["active", "past-due", "on-hold"] as const)(
  "no second plan: one is paid at Dodo, and we don't know it yet (%s)",
  async (state) => {
    hasPage();
    atDodo(state);
    const [status, error] = await problem(await press("checkout"));
    expect([status, error.code]).toEqual([409, "HAS_PLAN"]);
    expect(error.message).toContain("You don't need to pay again.");
    expect(warn.mock.lastCall?.[0]).toContain("billing_out_of_step");
    neverPaid(state, "succeeded"); // or we know it, but not that it is paid
    expect((await press("checkout")).status).toBe(409);
    expect(names().every((call) => String(call).startsWith("GET "))).toBe(true);
  },
);

test.each([
  ["just begun", "pending", null, ago(5)],
  ["the bank asks", "pending", "requires_customer_action", ago(5)],
  ["UPI, two days", "active", "processing", ago(2880)],
  ["Dodo looks at it", "pending", "requires_merchant_action", ago(2880)],
  ["a part is there", "active", "partially_captured", ago(60)],
  ["active, and no state yet", "active", null, ago(60)],
  ["a new word of Dodo", "pending", "something_new", ago(60)],
] as const)(
  "money that can still come stops a second payment (%s)",
  async (_, state, status, at) => {
    neverPaid(state, status, at);
    const [code, error] = await problem(await press("checkout"));
    expect([code, error.code]).toEqual([409, "HAS_PLAN"]);
    expect(error.message).toContain("If you didn't, please try again in 30 minutes.");
    expect(names().every((call) => String(call).startsWith("GET "))).toBe(true);
  },
);

test.each([
  ["pending", "failed", ago(1)],
  ["active", "cancelled", ago(1)],
  ["on-hold", "failed", ago(1)],
  ["pending", null, ago(60)], // begun and left
] as const)(
  "one that was never paid is ended first, then the page opens (%s, %s)",
  async (state, status, at) => {
    neverPaid(state, status, at);
    expect(await ok(await press("checkout"))).toEqual(newPage);
    expect(asked().slice(-2)).toEqual([
      [`PATCH ${sub}`, { status: "cancelled" }],
      ["POST /checkouts", expect.anything()],
    ]);
  },
);

test("no payment in the list: an active one stays, and one that was begun long ago ends", async () => {
  neverPaid("active");
  answers["GET /payments"] = { items: [] };
  expect((await press("checkout")).status).toBe(409);
  expect(names()).not.toContain(`PATCH ${sub}`);
  neverPaid("pending"); // made in January
  answers["GET /payments"] = { items: [] };
  answers["GET /subscriptions"] = {
    items: [{ ...recorded("pending").subscription, created_at: ago(60) }],
  };
  expect(await ok(await press("checkout"))).toEqual(newPage);
  expect(names()).toContain(`PATCH ${sub}`);
});

test("when Dodo won't end it, its payment is on the way after all", async () => {
  neverPaid("pending");
  answers[`PATCH ${sub}`] = [409, { code: "PAYMENT_IN_PROGRESS" }];
  expect(await problem(await press("checkout"))).toMatchObject([409, { code: "HAS_PLAN" }]);
  answers[`PATCH ${sub}`] = [500, { code: "BROKEN" }];
  expect(await problem(await press("checkout"))).toMatchObject([502, { code: "PAYMENTS_DOWN" }]);
  expect(opened()).toBe(false);
});

test.each(["cancelled-at-once", "expired", "failed"] as const)(
  "one that is over doesn't stop a new one (%s)",
  async (state) => {
    hasPage("growth");
    atDodo(state);
    expect(await ok(await press("checkout"))).toEqual(newPage);
    expect(names()).not.toContain(`PATCH ${sub}`);
  },
);

test("when Dodo doesn't say what the customer has, no page is made", async () => {
  hasPage("growth");
  delete answers["GET /subscriptions"];
  expect(await problem(await press("checkout"))).toMatchObject([502, { code: "PAYMENTS_DOWN" }]);
  expect(opened()).toBe(false);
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
  ["pending", "growth", "PLAN_CLOSED", "can't be changed now"],
] as const)("%s to %s is refused, and nothing is sent", async (state, planId, code, words) => {
  hasPlan(state);
  const [status, error] = await problem(await press("change", { planId }));
  expect([status, error.code]).toEqual([409, code]);
  expect(error.message).toContain(words);
  expect(asked()).toHaveLength(1);
});

test.each(["change", "cancel", "keep"] as const)("%s: without a plan it says so", async (name) => {
  const none = [404, "You don't have a paid plan. Open Plan and billing again."];
  const [status, error] = await problem(await press(name));
  expect([status, error.message]).toEqual(none);
  neverPaid("active");
  const [again, same] = await problem(await press(name));
  expect([again, same.message]).toEqual(none);
});

const calls = () => asked().slice(1); // the first one asks for the subscription
const removePlanned = [`DELETE ${sub}/change-plan/scheduled`];
const endLater = (yes: boolean) => [`PATCH ${sub}`, { cancel_at_next_billing_date: yes }];

test.each([
  ["active", [endLater(true)]],
  ["active-move-down-planned", [removePlanned, endLater(true)]],
  ["active-cancel-at-end", []],
] as const)("cancel, %s", async (state, expected) => {
  hasPlan(state);
  expect(await ok(await press("cancel"))).toEqual({});
  expect(calls()).toEqual(expected);
});

// "At the end" on one that is over would look like a plan that still runs. And only Dodo's message changes our side.
test.each(["change", "cancel", "keep"] as const)(
  "%s: over at Dodo but not here is told to the owner and to us, and nothing is sent",
  async (name) => {
    for (const state of ["cancelled-at-once", "expired", "failed"] as const) {
      startDodo();
      warn.mockClear();
      hasPlan(state);
      const [status, error] = await problem(await press(name, { planId: "growth" }));
      expect([status, error.code]).toEqual([409, "PLAN_CLOSED"]);
      expect(error.message).toContain("This plan has ended.");
      expect(calls()).toEqual([]);
      expect(warn.mock.calls.map(([line]) => JSON.parse(line))).toEqual([
        expect.objectContaining({ event: "billing_out_of_step", subscriptionId: "sub_test_0001" }),
      ]);
      expect(db.applyBillingEvent).not.toHaveBeenCalled();
    }
  },
);

const failedOne = { status: "failed", created_at: ago(3000) };
test.each([
  ["on its way", [failedOne, { status: "processing", created_at: ago(2000) }]],
  ["just begun", [{ status: null, created_at: ago(5) }, failedOne]],
  [
    "just paid, and the plan doesn't show it yet",
    [{ status: "succeeded", created_at: ago(0) }, failedOne],
  ],
])("cancel: an unpaid plan isn't ended while its money can come (%s)", async (_, items) => {
  for (const state of ["past-due", "on-hold"] as const) {
    hasPlan(state);
    answers["GET /payments"] = { items };
    const [status, error] = await problem(await press("cancel"));
    expect([status, error.code]).toEqual([409, "PLAN_CLOSED"]);
    expect(error.message).toContain("If you didn't, please try again in 30 minutes.");
  }
  expect(names().every((call) => String(call).startsWith("GET "))).toBe(true);
});

test("cancel: a payment that was begun and left doesn't hold an unpaid plan for ever", async () => {
  hasPlan("past-due");
  const paidBefore = { status: "succeeded", created_at: ago(50_000) };
  answers["GET /payments"] = {
    items: [{ status: null, created_at: ago(60) }, failedOne, paidBefore],
  };
  await ok(await press("cancel"));
  expect(calls().at(-1)).toEqual([`PATCH ${sub}`, { status: "cancelled" }]);
});

test("payments of 0, as after changing the card, neither stop nor allow anything", async () => {
  const card = [
    { status: "succeeded", total_amount: 0, created_at: ago(1) },
    { status: "requires_payment_method", total_amount: 0, created_at: ago(1) },
    { status: "failed", total_amount: 0, created_at: ago(1) },
  ];
  hasPlan("past-due");
  answers["GET /payments"] = { items: [...card, failedOne] };
  await ok(await press("cancel"));
  expect(calls().at(-1)).toEqual([`PATCH ${sub}`, { status: "cancelled" }]);

  neverPaid("on-hold");
  answers["GET /payments"] = { items: [...card, failedOne] };
  expect(await ok(await press("checkout"))).toEqual(newPage);
  neverPaid("active"); // its first payment isn't listed yet
  answers["GET /payments"] = { items: card };
  expect(await problem(await press("checkout"))).toMatchObject([409, { code: "HAS_PLAN" }]);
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

test("keep: a planned move that is gone already is fine", async () => {
  hasPlan("active-move-down-planned");
  answers[removePlanned[0] as string] = [404, { code: "SCHEDULED_PLAN_CHANGE_NOT_FOUND" }];
  expect((await press("keep")).status).toBe(200);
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

test.each([
  ["PLAN_CHANGE_PAYMENT_IN_PROGRESS", "If you didn't pay, please try again later today."],
  ["PLAN_CHANGE_PAYMENT_ALREADY_COMPLETED", "You have already paid for this change."],
  ["PREVIOUS_PAYMENT_PENDING", "With UPI this can take 2 to 3 days."],
])("no second payment for a change while Dodo says %s", async (code, words) => {
  hasPlan("active");
  answers[`POST ${sub}/change-plan`] = [409, { code }];
  const [status, error] = await problem(await press("change", { planId: "growth" }));
  expect([status, error.code]).toEqual([409, "PLAN_CLOSED"]);
  expect(error.message).toContain(words);
  hasPlan("active-move-down-planned"); // on Growth, so this goes down
  answers[`POST ${sub}/change-plan`] = [409, { code }];
  expect(await problem(await press("change"))).toEqual([409, error]);
});
