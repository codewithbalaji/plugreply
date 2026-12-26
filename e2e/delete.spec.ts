import { expect, type Page, test } from "@playwright/test";
import { checkScreen, direct, newOwner, sql, watchForBlocked } from "./helpers";

// Needs a build with NEXT_PUBLIC_DELETING=on. Dodo's part is played by e2e/dodo.mjs.
const dodo = "http://127.0.0.1:8798";
const soon = { timeout: 60_000 };

const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
const type = (page: Page, word: string) => page.getByLabel("To go on, type: delete").fill(word);
/** Every button and link that this screen or box shows is big enough for a thumb. */
async function areBig(page: Page, part: string) {
  for (const one of await page.locator(part).locator("button, a, input").all()) {
    expect((await one.boundingBox())?.height, await one.innerHTML()).toBeGreaterThanOrEqual(48);
  }
}

/** A bot, made straight in the database, so that nothing opens a website. */
async function addBot(page: Page, name: string) {
  const [account] = (await direct(page, "accounts?select=id")).body;
  const website_url = `https://${name}.example`;
  const body = { account_id: account.id, name: "Asha Help", store_name: "Asha", website_url };
  const made = await direct(page, "bots", { method: "POST", body });
  expect(made.status).toBe(201);
  return made.body[0] as { id: string; public_key: string; account_id: string };
}
const answers = (key: string) => sql(`select count(*) from public.resolve_bot('${key}')`);

test("an owner deletes the bot, and can still open Settings and the plan", async ({ browser }, {
  project,
}) => {
  test.setTimeout(180_000);
  const page = await newOwner(browser);
  const nothingBlocked = watchForBlocked(page);
  const bot = await addBot(page, "delete-bot");
  sql(`insert into public.sources (account_id, bot_id, type, faq_question, faq_answer, status)
       values ('${bot.account_id}', '${bot.id}', 'faq', 'Q', 'A', 'learned')`);
  await page.goto("/app/bot");
  await press(page, "Delete this bot");
  const box = page.getByRole("dialog", { name: "Delete your bot?" });
  await expect(box.getByRole("heading")).toBeFocused();
  await checkScreen(page, "delete-bot-box", project.name);
  await areBig(page, "dialog");

  // Escape closes the box, and the focus goes back to the button. Not in WebKit: a tap there never gave it the focus.
  await page.keyboard.press("Escape");
  await expect(box).toBeHidden();
  if (project.name === "desktop") {
    await expect(page.getByRole("button", { name: "Delete this bot" })).toBeFocused();
  }
  await press(page, "Delete this bot");
  await type(page, "remove");
  await page.keyboard.press("Enter");
  await expect(box.getByRole("alert")).toHaveText("Please type the word delete.");
  await checkScreen(page, "delete-wrong-word", project.name);
  expect(answers(bot.public_key)).toBe("1");

  await type(page, "Delete");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/app\/setup$/);
  await expect(page.getByText("Your bot is deleted.")).toBeFocused();
  await checkScreen(page, "setup-bot-deleted", project.name);
  expect(answers(bot.public_key)).toBe("0");
  expect((await direct(page, "bots?select=id")).body).toEqual([]);
  expect((await direct(page, "sources?select=id")).body).toEqual([]);

  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await checkScreen(page, "settings-without-bot", project.name);
  await page.getByRole("link", { name: "See your plan" }).click();
  await expect(page.getByText("You're on the Free plan")).toBeVisible();
  await page.goto("/app");
  await expect(page).toHaveURL(/\/app\/setup$/);
  // There is room for the next one.
  await addBot(page, "delete-bot-next");
  nothingBlocked();
});

test("an owner with a paid plan deletes the account, and keeps it after all", async ({ browser }, {
  project,
}) => {
  test.setTimeout(240_000);
  const page = await newOwner(browser);
  const nothingBlocked = watchForBlocked(page);
  const bot = await addBot(page, "delete-account");
  // The way back from paying has the subscription's number. Our page takes it off, so it is kept before that.
  await page.addInitScript(() => {
    const id = new URLSearchParams(location.search).get("subscription_id");
    if (id) sessionStorage.setItem("test-subscription", id);
  });
  await page.goto("/app/plan");
  await press(page, "Choose Starter");
  await press(page, "Continue to payment");
  await press(page, "Pay");
  await expect(page.getByText("You're on Starter now")).toBeVisible(soon);
  const id = await page.evaluate(() => sessionStorage.getItem("test-subscription"));
  const atDodo = async () => {
    const headers = { Authorization: "Bearer stand-in" };
    return (await (await fetch(`${dodo}/subscriptions/${id}`, { headers })).json()).status;
  };
  expect(await atDodo()).toBe("active");

  await page.goto("/app/settings");
  await expect(page.getByText("You're on the Starter plan.")).toBeVisible();
  await press(page, "Delete my account");
  const box = page.getByRole("dialog", { name: "Delete your account?" });
  await expect(box).toContainText("Your Starter plan ends now. You won't pay again");
  await checkScreen(page, "delete-account-box", project.name);
  await areBig(page, "dialog");
  await type(page, "delete");
  await press(page, "Delete account");

  const title = page.getByRole("heading", { name: /^Your account will be deleted after / });
  await expect(title).toBeFocused();
  await checkScreen(page, "account-deleted", project.name);
  await areBig(page, "main");
  expect(await atDodo()).toBe("cancelled");
  expect(answers(bot.public_key)).toBe("0");
  await page.goto("/app/chats"); // nothing else opens
  await expect(title).toBeVisible();
  expect((await direct(page, "bots?select=id")).body).toEqual([]);

  // Money comes after all: our webhook ends the plan again.
  const body = JSON.stringify({ type: "payment.succeeded", set: { status: "active" }, paid: true });
  const told = await fetch(`${dodo}/test/${id}`, { method: "POST", body });
  expect((await told.json()).webhook).toBe(200);
  expect(await atDodo()).toBe("cancelled");

  await press(page, "Keep my account");
  await expect(page.getByRole("heading", { name: "Your account is back." })).toBeFocused();
  await expect(page.getByText("Your bot shows on your website again")).toBeVisible();
  await expect(page.getByText("You're on the Free plan now.")).toBeVisible();
  await checkScreen(page, "account-kept", project.name);
  await press(page, "Open BellReply");
  await expect(page.getByRole("heading", { level: 1, name: "Asha" })).toBeVisible();
  expect(answers(bot.public_key)).toBe("1");
  await expect(async () => {
    const [plan] = (await direct(page, "rpc/my_plan", { method: "POST", body: {} })).body;
    expect(plan.plan_id).toBe("free");
  }).toPass(soon);
  nothingBlocked();
});
