// @vitest-environment node
import { DbError } from "@bellreply/db/functions";
import { Webhook } from "standardwebhooks";
import { beforeEach, expect, test, vi } from "vitest";
import {
  answers,
  asked,
  atDodo,
  db,
  products,
  recorded,
  secret,
  startDodo,
} from "../../../../test/fake-dodo";
import { queueSend, startServer } from "../../../../test/fake-server";
import { POST } from "./route";

vi.mock(
  "@opennextjs/cloudflare",
  async () => (await import("../../../../test/fake-server")).cloudflare,
);
vi.mock("@bellreply/db/functions", async (original) => ({
  ...(await original<object>()),
  ...(await import("../../../../test/fake-dodo")).db,
}));

const sub = "GET /subscriptions/sub_test_0001";
const lines = {
  log: vi.spyOn(console, "log"),
  warn: vi.spyOn(console, "warn"),
  error: vi.spyOn(console, "error"),
};
const logged = () => Object.values(lines).flatMap((line) => line.mock.calls.flat());

/** A message signed as Dodo signs it. */
function message(
  body: unknown,
  { key = secret, at = new Date(), sent = JSON.stringify(body) } = {},
): Request {
  return new Request("https://app.test/api/webhooks/dodo", {
    method: "POST",
    headers: {
      "webhook-id": "msg_1",
      "webhook-timestamp": String(Math.floor(at.getTime() / 1000)),
      "webhook-signature": new Webhook(key).sign("msg_1", at, JSON.stringify(body)),
    },
    body: sent,
  });
}

beforeEach(() => {
  startServer();
  startDodo();
  for (const line of Object.values(lines)) line.mockReset().mockImplementation(() => {});
});

const untouched = () => {
  expect(asked()).toEqual([]);
  expect(db.applyBillingEvent).not.toHaveBeenCalled();
};

const minutes = (n: number) => new Date(Date.now() + n * 60_000);
const active = recorded("active").message;
test.each([
  ["another secret", () => message(active, { key: `whsec_${btoa("somebody else's secret")}` })],
  [
    "a changed text",
    () => message(active, { sent: JSON.stringify(active).replace("active", "expired") }),
  ],
  ["6 minutes old", () => message(active, { at: minutes(-6) })],
  ["6 minutes too early", () => message(active, { at: minutes(6) })],
  ["no signature", () => new Request("https://app.test", { method: "POST", body: "{}" })],
  ["a huge text", () => message({ ...active, more: "a".repeat(200_000) })],
])("%s: refused, and nothing is asked or saved", async (_, make) => {
  expect((await POST(make())).status).toBe(401);
  untouched();
});

test("a body without an end isn't read to its end", async () => {
  let parts = 0;
  const body = new ReadableStream({
    pull(stream) {
      parts++;
      stream.enqueue(new Uint8Array(50_000));
    },
  });
  const init = { method: "POST", body, duplex: "half" } as RequestInit;
  expect((await POST(new Request("https://app.test", init))).status).toBe(401);
  expect(parts).toBeLessThan(10);
  untouched();
});

test("4 minutes old is fine", async () => {
  atDodo("active");
  expect((await POST(message(active, { at: minutes(-4) }))).status).toBe(200);
});

test("what Dodo says now counts, not what the message says", async () => {
  // The message is from before the cancellation.
  atDodo("active-cancel-at-end");
  let askedAt = 0;
  const real = fetch;
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
    askedAt = Date.now();
    return real(url, init);
  });
  expect((await POST(message(active))).status).toBe(200);
  const [, event] = db.applyBillingEvent.mock.lastCall ?? [];
  expect(event).toEqual({
    eventId: "msg_1",
    type: active.type,
    lookedAt: expect.any(String),
    pastDueEndsAt: null,
    subscription: {
      id: "sub_test_0001",
      customerId: "cus_test_0001",
      planId: "starter",
      status: "active",
      isPaid: true,
      cancelAtEnd: true,
      paidUntil: "2027-02-10T06:30:00.021294Z",
      createdAt: "2027-01-10T06:30:00.084810Z",
      nextPlanId: null,
      nextPlanAt: null,
    },
  });
  expect(Date.parse(event.lookedAt)).toBeLessThanOrEqual(askedAt);
});

test("active before the money isn't paid yet, and the message about the money asks again", async () => {
  atDodo("active");
  answers["GET /payments"] = { items: [] };
  await POST(message(active));
  expect(db.applyBillingEvent.mock.lastCall?.[1].subscription).toMatchObject({
    status: "active",
    isPaid: false,
  });
  // Dodo must be asked only for the ones that succeeded: one that waits is a payment too.
  expect(asked().map(([call]) => call)).toEqual([
    sub,
    "GET /payments?subscription_id=sub_test_0001&status=succeeded&page_size=20",
  ]);

  atDodo("active");
  const data = { payload_type: "Payment", payment_id: "pay_1", subscription_id: "sub_test_0001" };
  await POST(message({ type: "payment.succeeded", data }));
  expect(db.applyBillingEvent.mock.lastCall?.[1]).toMatchObject({
    type: "payment.succeeded",
    subscription: { id: "sub_test_0001", isPaid: true },
  });
});

test("a payment of 0, as after changing the card, isn't money", async () => {
  atDodo("active");
  const card = { status: "succeeded", total_amount: 0, created_at: "2027-01-12T06:30:00Z" };
  answers["GET /payments"] = { items: [card] };
  await POST(message(active));
  expect(db.applyBillingEvent.mock.lastCall?.[1].subscription).toMatchObject({ isPaid: false });
  answers["GET /payments"] = { items: [card, { ...card, total_amount: 99_900 }] };
  await POST(message(active));
  expect(db.applyBillingEvent.mock.lastCall?.[1].subscription).toMatchObject({ isPaid: true });
});

test("Dodo's button Send example names a subscription that isn't there: written down, not sent again", async () => {
  answers[sub] = [404, { code: "NOT_FOUND", message: "for owner@example.com" }];
  answers["GET /payments"] = { items: [] };
  db.applyBillingEvent.mockResolvedValue({ result: "not_at_dodo", twoSubscriptions: false });
  expect((await POST(message(active))).status).toBe(200);
  // The database keeps it as one that may come again: Dodo can be behind itself.
  expect(db.applyBillingEvent.mock.lastCall?.[1]).toMatchObject({
    subscription: null,
    problem: "not_at_dodo",
  });
  expect(logged().map((line) => JSON.parse(line))).toEqual([
    { event: "dodo_message", type: active.type, result: "not_at_dodo" },
  ]);
});

test("a failed payment: the deadline comes from the message", async () => {
  atDodo("past-due");
  const failed = recorded("past-due").message;
  Object.assign(failed.data, { past_due_ends_at: "2027-02-13T06:30:00Z" });
  await POST(message(failed));
  expect(db.applyBillingEvent.mock.lastCall?.[1]).toMatchObject({
    pastDueEndsAt: "2027-02-13T06:30:00Z",
    subscription: { status: "past_due" },
  });
});

test("a planned move down, and a product that isn't ours", async () => {
  const planned = atDodo("active-move-down-planned");
  await POST(message(active));
  expect(db.applyBillingEvent.mock.lastCall?.[1].subscription).toMatchObject({
    planId: "growth",
    nextPlanId: "starter",
    nextPlanAt: planned.scheduled_change?.effective_at,
  });
  answers[sub] = {
    ...planned,
    product_id: "pdt_other",
    scheduled_change: { product_id: "pdt_other", effective_at: "2027-02-10T06:30:00Z" },
  };
  await POST(message(active));
  expect(db.applyBillingEvent.mock.lastCall?.[1].subscription).toMatchObject({
    planId: null,
    nextPlanId: null,
    nextPlanAt: null,
  });
  expect(products.growth).not.toBe(products.starter);
});

test("a message about something else is written down, without asking Dodo", async () => {
  db.applyBillingEvent.mockResolvedValue({ result: "ignored", twoSubscriptions: false });
  for (const other of [
    { type: "payment.succeeded", data: { payment_id: "pay_1", subscription_id: null } },
    { type: "dispute.opened", data: { dispute_id: "dis_1", subscription_id: "sub_test_0001" } },
  ]) {
    expect((await POST(message(other))).status).toBe(200);
    expect(db.applyBillingEvent.mock.lastCall?.[1]).toMatchObject({
      type: other.type,
      subscription: null,
      problem: undefined,
    });
  }
  expect(asked()).toEqual([]);
});

test.each(["repeated", "older", "unknown_customer", "unknown_product"])(
  "%s: 200, a line with the code, and no emails",
  async (result) => {
    atDodo("active");
    db.applyBillingEvent.mockResolvedValue({ result, twoSubscriptions: false });
    expect((await POST(message(active))).status).toBe(200);
    expect(logged()).toEqual([
      JSON.stringify({ event: "dodo_message", type: active.type, result }),
    ]);
    expect(db.alertsToQueue).not.toHaveBeenCalled();
  },
);

test("two paid plans are told to us", async () => {
  atDodo("active");
  db.applyBillingEvent.mockResolvedValue({ result: "applied", twoSubscriptions: true });
  expect((await POST(message(active))).status).toBe(200);
  expect(lines.error.mock.calls.flat()).toEqual([
    JSON.stringify({ event: "two_subscriptions", subscriptionId: "sub_test_0001" }),
  ]);
});

const end = "PATCH /subscriptions/sub_test_0001";
const endings = () => asked().filter(([call]) => call === end);
const late = (event: string, status: string) =>
  JSON.stringify({ event, subscriptionId: "sub_test_0001", status });

test.each(["applied", "repeated", "older"])(
  "money for a deleted account (%s): the plan ends at Dodo, and we are told",
  async (result) => {
    atDodo("active");
    answers[end] = {};
    db.applyBillingEvent.mockResolvedValue({
      result,
      twoSubscriptions: false,
      accountDeleted: true,
    });
    expect((await POST(message(active))).status).toBe(200);
    expect(endings()).toEqual([[end, { status: "cancelled" }]]);
    expect(lines.error.mock.calls.flat()).toEqual([late("paid_after_delete", "active")]);
  },
);

test("a plan of a deleted account that Dodo won't end: 500, and the same message tries again", async () => {
  atDodo("active");
  db.applyBillingEvent.mockResolvedValue({
    result: "applied",
    twoSubscriptions: false,
    accountDeleted: true,
  });
  expect((await POST(message(active))).status).toBe(500);
  answers[end] = {};
  db.applyBillingEvent.mockResolvedValue({
    result: "repeated",
    twoSubscriptions: false,
    accountDeleted: true,
  });
  expect((await POST(message(active))).status).toBe(200);
  expect(endings()).toHaveLength(2);
});

test("a deleted account whose plan is over: only new money is worth a line", async () => {
  atDodo("cancelled-at-once");
  db.applyBillingEvent.mockResolvedValue({
    result: "applied",
    twoSubscriptions: false,
    accountDeleted: true,
  });
  const { data } = active;
  await POST(message({ type: "subscription.cancelled", data }));
  expect(lines.error).not.toHaveBeenCalled();
  await POST(message({ type: "payment.succeeded", data }));
  expect(lines.error.mock.calls.flat()).toEqual([late("paid_after_delete", "cancelled")]);
  // One that nobody ever paid ends without a line.
  atDodo("pending");
  answers["GET /payments"] = { items: [] };
  answers[end] = {};
  await POST(message({ type: "subscription.updated", data }));
  expect(lines.error).toHaveBeenCalledOnce();
  expect(endings()).toHaveLength(1);
});

test("waiting emails go to the queue, and trouble with them changes nothing", async () => {
  atDodo("active");
  db.alertsToQueue.mockResolvedValue(["alert-1", "alert-2"]);
  expect((await POST(message(active))).status).toBe(200);
  expect(queueSend.mock.calls).toEqual([
    [{ type: "alert", alertId: "alert-1" }],
    [{ type: "alert", alertId: "alert-2" }],
  ]);
  queueSend.mockRejectedValue(new Error("over the limit"));
  expect((await POST(message(active))).status).toBe(200);
  db.alertsToQueue.mockRejectedValue(new DbError("NO_ANSWER", "alerts_to_queue"));
  expect((await POST(message(active))).status).toBe(200);
});

test.each([
  ["Dodo doesn't answer", () => delete answers[sub]],
  ["Dodo doesn't say if it is paid", () => delete answers["GET /payments"]],
  [
    "Dodo refuses",
    () => Object.assign(answers, { [sub]: [500, { code: "X", message: "owner@example.com" }] }),
  ],
  [
    "the database doesn't answer",
    () => db.applyBillingEvent.mockRejectedValue(new DbError("NO_ANSWER", "apply_billing_event")),
  ],
  ["our secret key is missing", () => vi.stubEnv("SUPABASE_SECRET_KEY", undefined)],
  ["a setting is missing", () => vi.stubEnv("DODO_PRODUCT_GROWTH_MONTHLY", undefined)],
  ["the message can't be read", () => vi.stubEnv("DODO_WEBHOOK_SECRET", "whsec_%%%")],
])("%s: 500, so Dodo sends it again", async (_, breakIt) => {
  atDodo("active");
  breakIt();
  expect((await POST(message(active))).status).toBe(500);
  expect(queueSend).not.toHaveBeenCalled();
  expect(logged()).toHaveLength(1);
});

test("on production, without any of Dodo's settings: 500, and nobody is asked", async () => {
  atDodo("active");
  vi.stubEnv("APP_ENV", "prod");
  for (const name of Object.keys(process.env)) {
    if (/^DODO_|^BILLING_ACCOUNTS$/.test(name)) vi.stubEnv(name, undefined);
  }
  expect((await POST(message(active))).status).toBe(500);
  expect(asked()).toEqual([]);
  expect(db.applyBillingEvent).not.toHaveBeenCalled();
});

test("no line in the log has the owner's name, email or a key", async () => {
  atDodo("active");
  await POST(message(active));
  await POST(message(active, { key: `whsec_${btoa("somebody else's secret")}` }));
  answers[sub] = [500, { code: "X", message: "owner@example.com" }];
  await POST(message(active));
  expect(logged()).toHaveLength(3);
  expect(logged().join()).not.toMatch(/example\.com|Test Shop|dodo-key|whsec_|sb_secret/);
});
