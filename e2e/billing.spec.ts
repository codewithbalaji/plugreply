import { createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { checkScreen, direct, newOwner, watchForBlocked } from "./helpers";

// Dodo's part is played by e2e/dodo.mjs.
const dodo = "http://127.0.0.1:8798";
const soon = { timeout: 60_000 }; // "a test payment raises the limits within 1 minute"

async function pay(page: Page, price: string, button = "Pay") {
  await expect(page.getByRole("heading", { name: `Pay ${price}` })).toBeVisible();
  await page.getByRole("button", { name: button, exact: true }).click();
}

/** The way back from paying has the subscription's number. Our page takes it off, so it is kept before that. */
const keepNumber = (page: Page) =>
  page.addInitScript(() => {
    const id = new URLSearchParams(location.search).get("subscription_id");
    if (id) sessionStorage.setItem("test-subscription", id);
  });
const numberOf = (page: Page) =>
  page.evaluate(() => sessionStorage.getItem("test-subscription") ?? "");

/** What only time brings: changes the subscription at the stand-in, which then tells our server. */
async function happens(id: string, what: object): Promise<number> {
  const response = await fetch(`${dodo}/test/${id}`, {
    method: "POST",
    body: JSON.stringify(what),
  });
  expect(response.status).toBe(200);
  return (await response.json()).webhook;
}

/** A signed message with an id of our choice. The stand-in makes a new one each time. */
async function send(messageId: string, subscriptionId: string): Promise<number> {
  const settings = readFileSync("apps/dashboard/.env.local", "utf8");
  const secret = /^DODO_WEBHOOK_SECRET=whsec_(.+)$/m.exec(settings)?.[1] ?? "";
  const body = JSON.stringify({
    type: "subscription.active",
    data: { subscription_id: subscriptionId },
  });
  const time = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", Buffer.from(secret, "base64"))
    .update(`${messageId}.${time}.${body}`)
    .digest("base64");
  const response = await fetch("http://localhost:3000/api/webhooks/dodo", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "webhook-id": messageId,
      "webhook-timestamp": time,
      "webhook-signature": `v1,${signature}`,
    },
    body,
  });
  return response.status;
}

test("an owner buys a plan, moves up and down, cancels, changes their mind, and a payment fails", async ({
  browser,
}, { project }) => {
  test.setTimeout(360_000);
  const page = await newOwner(browser);
  const nothingBlocked = watchForBlocked(page);
  await keepNumber(page);
  const [account] = (await direct(page, "accounts?select=id")).body;
  const bot = {
    account_id: account.id,
    name: "Billing Help",
    store_name: "Asha Sarees",
    website_url: "https://billing.example",
    allowed_domains: ["billing.example"],
  };
  expect((await direct(page, "bots", { method: "POST", body: bot })).status).toBe(201);
  const press = (name: string) => page.getByRole("button", { name, exact: true }).click();
  const box = (name: string) => page.getByRole("dialog", { name });
  const myPlan = async () =>
    (await direct(page, "rpc/my_plan", { method: "POST", body: {} })).body[0];

  // Whoever only opens this address has paid nothing, and gets nothing.
  await page.goto("/app/plan?paid=1&email=owner%40example.com");
  await expect(page.getByText("Confirming your payment…")).toBeVisible();
  await expect(page).toHaveURL(/\/app\/plan\?paid=1$/);
  await expect(page.getByText("You're on the Free plan")).toBeVisible();
  await checkScreen(page, "plan-confirming", project.name);

  // Buys Starter, at the second try.
  await page.goto("/app/plan");
  await expect(page.getByRole("button", { name: "Choose Growth" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Bills and payment method" })).toBeHidden();
  await press("Choose Starter");
  await expect(box("Choose Starter")).toContainText("₹999 a month, with GST");
  await checkScreen(page, "plan-buy-box", project.name);
  await press("Continue to payment");
  await press("Don't pay");
  await expect(page).toHaveURL(/\/app\/plan$/);
  await expect(page.getByText("You're on the Free plan")).toBeVisible();
  await expect(page.getByText("Confirming your payment…")).toBeHidden();
  await press("Choose Starter");
  await press("Continue to payment");
  await pay(page, "₹999", "Pay, the money comes later"); // like UPI
  await expect(page.getByText("Confirming your payment…")).toBeVisible();
  const id = await numberOf(page);
  expect(id).toMatch(/^sub_/);
  // Dodo calls it active, but the money isn't here.
  expect(await happens(id, { type: "subscription.active" })).toBe(200);
  expect((await myPlan()).plan_id).toBe("free");
  expect(await happens(id, { type: "payment.succeeded", paid: true })).toBe(200);
  await expect(page.getByText("You're on Starter now")).toBeVisible(soon);
  await expect(page).toHaveURL(/\/app\/plan$/);
  await expect(
    page.getByRole("heading", { name: "Messages left this month: 2,000 of 2,000" }),
  ).toBeVisible();
  await expect(page.getByText(/^Next payment on /)).toBeVisible();
  await checkScreen(page, "plan-starter", project.name);
  for (const part of await page.locator("main").locator("button, a").all()) {
    expect((await part.boundingBox())?.height, await part.innerHTML()).toBeGreaterThanOrEqual(48);
  }

  // Up to Growth.
  await press("Choose Growth");
  await expect(box("Choose Growth")).toContainText("Your new month starts today.");
  await press("Continue to payment");
  await pay(page, "₹2,499");
  await expect(page.getByText("You're on Growth now")).toBeVisible(soon);
  expect(await numberOf(page)).toBe(id); // the same subscription, not a second one
  await expect(
    page.getByRole("heading", { name: "Messages left this month: 6,000 of 6,000" }),
  ).toBeVisible();

  // Down to Starter, and back.
  await press("Choose Starter");
  await expect(box("Move to Starter?")).toContainText("Your Growth plan stays until");
  await checkScreen(page, "plan-smaller-box", project.name);
  await press("Move to Starter");
  await expect(page.getByText(/^Your plan becomes Starter on /)).toBeVisible(soon);
  await expect(page.getByText(/^Starts on /)).toBeVisible();
  expect((await myPlan()).plan_id).toBe("growth"); // until that day
  await press("Keep my plan");
  await expect(page.getByText("You keep your plan")).toBeVisible(soon);

  // Cancels, and back.
  await press("Cancel plan");
  await box("Cancel your plan?").getByRole("button", { name: "Cancel plan" }).click();
  await expect(page.getByText(/^Your plan ends on /)).toBeVisible(soon);
  await expect(page.getByRole("button", { name: /^Choose / })).toHaveCount(0);
  await checkScreen(page, "plan-ending", project.name);
  await press("Keep my plan");
  await expect(page.getByText("You keep your plan")).toBeVisible(soon);
  await expect(page.getByText(/^Next payment on /)).toBeVisible();

  // The same message twice, and one with a wrong signature, change nothing.
  const before = await myPlan();
  const messageId = `msg_${randomUUID()}`;
  expect(await send(messageId, id)).toBe(200);
  expect(await send(messageId, id)).toBe(200);
  expect(await happens(id, { type: "subscription.expired", wrong: true })).toBe(401);
  expect(await myPlan()).toEqual(before);

  // The bills are on Dodo's page. Back from there, the button works again.
  await press("Bills and payment method");
  await expect(page.getByRole("heading", { name: "Bills and payment method" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("button", { name: "Bills and payment method" })).toBeEnabled();

  // A monthly payment fails. Every screen says so, and leads to the payment.
  const pastDue = {
    type: "subscription.past_due",
    set: { status: "past_due" },
    past_due_ends_at: new Date(Date.now() + 3 * 24 * 60 * 60_000).toISOString(),
  };
  expect(await happens(id, pastDue)).toBe(200);
  await page.goto("/app");
  await expect(page.getByText("Your payment didn't go through")).toBeVisible();
  await expect(page.getByText(/^Your plan stays until /)).toBeVisible();
  await checkScreen(page, "home-unpaid", project.name);
  await press("Update payment");
  await expect(page.getByRole("heading", { name: "Bills and payment method" })).toBeVisible();

  // Paid after all: the plan goes on.
  const active = { type: "subscription.active", set: { status: "active" } };
  expect(await happens(id, active)).toBe(200);
  await page.goto("/app/plan");
  await expect(page.getByText("You're on the Growth plan")).toBeVisible();
  await expect(page.getByText("Your payment didn't go through")).toBeHidden();

  // It fails again, and this time the owner starts over.
  expect(await happens(id, pastDue)).toBe(200);
  await page.reload();
  await expect(page.getByRole("button", { name: "Update payment" })).toBeVisible();
  await checkScreen(page, "plan-unpaid", project.name);
  await press("Cancel it and choose again");
  await box("Cancel the unpaid plan?").getByRole("button", { name: "Cancel plan" }).click();
  await expect(page.getByText("The unpaid plan is cancelled")).toBeVisible(soon);
  await expect(page.getByText("You're on the Free plan")).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose Starter" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Bills and payment method" })).toBeVisible();
  nothingBlocked();
});
