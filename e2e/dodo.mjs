// The stand-in for Dodo: plans can be bought in the browser tests without Dodo and without money. It answers the
// calls of apps/dashboard/lib/dodo.ts from memory, has a payment page, and sends signed messages to our webhook.
// Our server uses it only while DODO_API_ORIGIN is set, which it refuses everywhere but on a computer and on GitHub.
//
// On your computer: `node e2e/dodo.mjs settings >> apps/dashboard/.env.local` once, then `node e2e/dodo.mjs` beside
// the dashboard. On GitHub, browser-stack and playwright.config.ts do both.
//
// In a test:
// - Every account may buy. The payment page has the buttons "Pay" and "Don't pay". The message comes 2 seconds
//   after paying, so "Confirming your payment…" is seen first. "Pay, the money comes later" is like UPI: Dodo calls the
//   subscription active, but nothing is paid until the test says { "type": "payment.succeeded", "paid": true }. On the
//   page for moving up it changes nothing until then, and Dodo makes no other page. "Start paying, then go back" leaves
//   a payment that was only begun: the page stays open, and can still be paid.
// - Changing and cancelling send their message at once.
// - What only time brings, a test asks for. The address after paying has `subscription_id`, as with Dodo:
//     await fetch("http://127.0.0.1:8798/test/<subscription_id>", { method: "POST", body: JSON.stringify(...) })
//   { "type": "subscription.past_due", "set": { "status": "past_due" }, "past_due_ends_at": "2027-01-17T00:00:00Z" }
//   { "type": "subscription.active", "set": { "status": "active" } }     it is paid after all
//   { "type": "subscription.cancelled", "set": { "status": "cancelled", "cancel_at_next_billing_date": false } }
//                                                                        the end of a cancelled plan
//   { "type": "subscription.plan_changed", "month": true }               the next month: a planned move happens
//   "payment": "processing" with any of them: its newest payment is on the way. Then no plan change is possible.
//   It answers when our webhook has: { "webhook": 200 }. "wrong": true signs with another secret.
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

const port = 8798;
const here = `http://127.0.0.1:${port}`;

if (process.argv[2] === "settings") {
  console.log(`DODO_API_ORIGIN=${here}
DODO_API_KEY=stand-in
DODO_WEBHOOK_SECRET=whsec_${randomBytes(24).toString("base64")}
DODO_PRODUCT_STARTER_MONTHLY=pdt_starter
DODO_PRODUCT_GROWTH_MONTHLY=pdt_growth
DODO_ENV=test_mode`);
  process.exit();
}

const file = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
/** All the fields that Dodo sends. */
const example = JSON.parse(file("fixtures/dodo/active.json")).subscription;
const prices = { pdt_starter: "₹999", pdt_growth: "₹2,499" };
const customers = new Map();
const subscriptions = new Map();
/** Payment pages: { product, paidUrl, back, paid }, with a `customer` or the `subscription` that changes. */
const pages = new Map();
/** The payments of each subscription, the newest last: { status, created_at } */
const payments = new Map();
/** Moves up that were started and aren't paid yet: the subscription's number and its page. */
const started = new Map();
const newest = ({ subscription_id }) => payments.get(subscription_id)?.at(-1);
/** The newest payment goes on to this state. When it is over already, there is a new one. */
function money(subscription, status) {
  const last = newest(subscription);
  if (last && !["succeeded", "failed"].includes(last.status)) {
    last.status = status;
    return;
  }
  const { subscription_id } = subscription;
  const all = payments.get(subscription_id) ?? [];
  payments.set(subscription_id, [...all, { status, created_at: new Date().toISOString() }]);
}

const newId = (kind) => `${kind}_${randomUUID().replaceAll("-", "")}`;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const refused = (status, code) => [status, { code, message: "Refused by the stand-in" }];
/** The same day of the next month, or its last day. */
function monthAfter(date) {
  const next = new Date(date);
  const day = next.getUTCDate();
  next.setUTCMonth(next.getUTCMonth() + 1);
  if (next.getUTCDate() !== day) next.setUTCDate(0);
  return next.toISOString();
}

/** Sends a message as Dodo does, signed as standardwebhooks.com says, and up to three times. */
async function tell(type, subscription, { past_due_ends_at = null, wrong = false } = {}) {
  const [, right] = /^DODO_WEBHOOK_SECRET=whsec_(.+)$/m.exec(file("../apps/dashboard/.env.local"));
  const secret = wrong ? randomBytes(24) : Buffer.from(right, "base64");
  const id = newId("msg");
  const body = JSON.stringify({
    business_id: "bus_test",
    type,
    timestamp: new Date().toISOString(),
    data: {
      payload_type: type.startsWith("payment.") ? "Payment" : "Subscription",
      ...subscription,
      past_due_ends_at,
    },
  });
  let status = 0;
  for (let round = 0; round < 3; round++) {
    if (round > 0) await wait(1000);
    const time = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", secret).update(`${id}.${time}.${body}`).digest("base64");
    status = await fetch("http://localhost:3000/api/webhooks/dodo", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "webhook-id": id,
        "webhook-timestamp": String(time),
        "webhook-signature": `v1,${signature}`,
      },
      body,
    }).then(
      (response) => response.status,
      () => 0,
    );
    if (status === 200 || wrong) break;
  }
  console.log(`${type}: ${status}`);
  return status;
}

/** Tells it after our server has its answer, as Dodo does. */
const tellSoon = (type, subscription, ms = 100) => {
  wait(ms).then(() => tell(type, subscription).catch(console.error));
};

/** A first plan: the subscription is there as soon as a payment is begun. */
function begin(page) {
  if (page.begun) return;
  page.begun = {
    ...example,
    subscription_id: newId("sub"),
    customer: page.customer,
    product_id: page.product,
    status: "pending",
    created_at: new Date().toISOString(),
  };
  subscriptions.set(page.begun.subscription_id, page.begun);
  money(page.begun, null);
}

function pay(page, hasMoney) {
  page.paid = true;
  if (!page.subscription) begin(page);
  const now = new Date().toISOString();
  const subscription = page.subscription ?? page.begun;
  Object.assign(subscription, {
    status: "active",
    product_id: page.product,
    previous_billing_date: now,
    next_billing_date: monthAfter(now),
    scheduled_change: null,
  });
  money(subscription, hasMoney ? "succeeded" : "processing");
  const type = page.subscription ? "subscription.plan_changed" : "subscription.active";
  tellSoon(type, subscription, 2000);
  return subscription;
}

const html = (title, inside = "") => `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width"><title>${title}</title><h1>${title}</h1>${inside}</html>`;

/** What a call gets: [status, body]. A text is a page, and { to } sends the browser on. */
const routes = {
  "GET /": () => [200, html("Stand-in for Dodo")],

  "GET /payments": (_, __, ask) => {
    const subscription_id = ask.get("subscription_id");
    const wanted = ask.get("status");
    const items = (payments.get(subscription_id) ?? [])
      .filter(({ status }) => !wanted || status === wanted)
      .map((payment) => ({
        payment_id: "pay_1",
        subscription_id,
        total_amount: 99_900,
        ...payment,
      }));
    return [200, { items }];
  },
  "GET /subscriptions": (_, __, ask) => {
    const isTheirs = ({ customer }) => customer.customer_id === ask.get("customer_id");
    return [200, { items: [...subscriptions.values()].filter(isTheirs) }];
  },
  "GET /checkouts/:id": ({ begun, expires_at }) => [
    200,
    { payment_status: (begun && newest(begun).status) ?? null, expires_at },
  ],
  "POST /checkouts/:id/expire": (page) => {
    if (page.begun || page.isClosed) return refused(409, "CHECKOUT_SESSION_NOT_OPEN");
    Object.assign(page, { isClosed: true, expires_at: new Date().toISOString() });
    return [200, {}];
  },

  "POST /customers": (_, { email, name }) => {
    if (!email || !name) return refused(400, "INVALID_REQUEST_PARAMETERS");
    const customer = { customer_id: newId("cus"), email, name };
    customers.set(customer.customer_id, customer);
    return [200, customer];
  },

  "POST /checkouts": (_, { product_cart, customer, return_url, cancel_url }) => {
    const [{ product_id: product }] = product_cart;
    if (!prices[product]) return refused(422, "INVALID_REQUEST_PARAMETERS");
    const known = customers.get(customer.customer_id);
    if (!known) return refused(404, "NOT_FOUND");
    const session_id = newId("cks");
    const isTheirs = (one) => one.customer === known && one.status === "active";
    if ([...subscriptions.values()].some(isTheirs))
      return refused(400, "CUSTOMER_HAS_EXISTING_SUBSCRIPTION");
    pages.set(session_id, {
      product,
      customer: known,
      paidUrl: return_url,
      back: cancel_url,
      expires_at: new Date(Date.now() + 20 * 60_000).toISOString(),
    });
    return [200, { session_id, checkout_url: `${here}/pay/${session_id}` }];
  },

  "GET /subscriptions/:id": (subscription) => [200, subscription],

  "PATCH /subscriptions/:id": (subscription, { status, cancel_at_next_billing_date = false }) => {
    if (status === "cancelled") subscription.status = status;
    subscription.cancel_at_next_billing_date = cancel_at_next_billing_date;
    tellSoon(status ? "subscription.cancelled" : "subscription.updated", subscription);
    return [200, subscription];
  },

  "POST /subscriptions/:id/change-plan": (subscription, wish) => {
    const { product_id: product, return_url } = wish;
    if (subscription.status !== "active")
      return refused(422, "INACTIVE_SUBSCRIPTION_PLAN_CHANGE_NOT_SUPPORTED");
    if (subscription.cancel_at_next_billing_date)
      return refused(422, "PLAN_CHANGE_NOT_ALLOWED_FOR_SCHEDULED_CANCELLATION");
    if (newest(subscription).status === "processing")
      return refused(409, "PREVIOUS_PAYMENT_PENDING");
    if (wish.effective_at === "next_billing_date") {
      if (wish.proration_billing_mode !== "full_immediately")
        return refused(422, "INVALID_PRORATION_MODE_WITH_NEXT_BILLING_DATE");
      const effective_at = subscription.next_billing_date;
      subscription.scheduled_change = { product_id: product, effective_at };
      tellSoon("subscription.updated", subscription);
      return [200, {}];
    }
    if (!wish.collect_via_payment_link || wish.on_payment_failure !== "prevent_change")
      return refused(422, "INVALID_REQUEST_PARAMETERS");
    if (started.has(subscription.subscription_id))
      return refused(409, "PLAN_CHANGE_PAYMENT_IN_PROGRESS");
    const payment_id = newId("pay");
    pages.set(payment_id, {
      product,
      subscription,
      paidUrl: return_url,
      back: return_url.split("?")[0],
    });
    return [200, { payment_id, payment_link: `${here}/pay/${payment_id}` }];
  },

  "DELETE /subscriptions/:id/change-plan/scheduled": (subscription) => {
    if (!subscription.scheduled_change) return refused(404, "SCHEDULED_PLAN_CHANGE_NOT_FOUND");
    subscription.scheduled_change = null;
    tellSoon("subscription.updated", subscription);
    return [204];
  },

  "POST /customers/:id/customer-portal/session": () => [200, { link: `${here}/bills` }],
  "GET /bills": () => [200, html("Bills and payment method")],

  "GET /pay/:id": ({ product, paid, isClosed }) => {
    if (paid || isClosed) return [200, html("This page is closed")];
    const buttons = `<button name="pay" value="yes">Pay</button>
      <button name="pay" value="later">Pay, the money comes later</button>
      <button name="pay" value="begin">Start paying, then go back</button>
      <button name="pay" value="no">Don't pay</button>`;
    return [200, html(`Pay ${prices[product]}`, `<form method="post">${buttons}</form>`)];
  },
  "POST /pay/:id": (page, form) => {
    const isDone = page.paid || page.isClosed;
    if (form.pay === "begin" && !isDone && !page.subscription) begin(page);
    if (["no", "begin"].includes(form.pay) || isDone) return [303, { to: page.back }];
    const to = new URL(page.paidUrl);
    if (form.pay === "later" && page.subscription)
      started.set(page.subscription.subscription_id, page);
    else pay(page, form.pay === "yes");
    to.searchParams.set("subscription_id", (page.subscription ?? page.begun).subscription_id);
    to.searchParams.set("status", "active");
    return [303, { to: to.href }];
  },

  "POST /test/:id": async (subscription, { type, set, month, paid, payment, ...how }) => {
    const page = started.get(subscription.subscription_id);
    if (paid && page) pay(page, true);
    else if (paid) money(subscription, "succeeded");
    if (paid) started.delete(subscription.subscription_id);
    if (["past_due", "on_hold"].includes(set?.status)) money(subscription, "failed");
    if (set?.status === "active") money(subscription, "succeeded");
    if (payment) money(subscription, payment);
    if (month) {
      const { scheduled_change, next_billing_date } = subscription;
      if (scheduled_change) subscription.product_id = scheduled_change.product_id;
      subscription.scheduled_change = null;
      subscription.next_billing_date = monthAfter(next_billing_date);
    }
    Object.assign(subscription, set);
    return [200, { webhook: await tell(type, subscription, how) }];
  },
};

createServer(async (req, res) => {
  const send = (status, body) => {
    const isPage = typeof body === "string";
    res.writeHead(status, {
      "content-type": isPage ? "text/html; charset=utf-8" : "application/json",
      ...(body?.to && { location: body.to }),
    });
    res.end(isPage || body === undefined ? body : JSON.stringify(body));
  };
  try {
    const { pathname, searchParams } = new URL(req.url, here);
    const [, kind, id] = pathname.split("/");
    const rows =
      id && { customers, subscriptions, checkouts: pages, pay: pages, test: subscriptions }[kind];
    const route = routes[`${req.method} ${rows ? pathname.replace(id, ":id") : pathname}`];
    const isCall = ["customers", "checkouts", "subscriptions", "payments"].includes(kind);
    if (isCall && req.headers.authorization !== "Bearer stand-in")
      return send(...refused(401, "UNAUTHORIZED"));
    const row = rows?.get(id);
    if (!route || (rows && !row)) return send(...refused(404, "NOT_FOUND"));
    let text = "";
    for await (const part of req) text += part;
    const isForm = req.headers["content-type"]?.startsWith("application/x-www-form-urlencoded");
    const body = isForm ? Object.fromEntries(new URLSearchParams(text)) : JSON.parse(text || "{}");
    send(...(await route(row, body, searchParams)));
  } catch (error) {
    console.error(error);
    send(...refused(500, "INTERNAL_SERVER_ERROR"));
  }
}).listen(port, "127.0.0.1");
