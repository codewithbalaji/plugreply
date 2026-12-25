import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";
import {
  askBot,
  checkScreen,
  direct,
  newOwner,
  openChat,
  picture,
  visitor,
  watchForBlocked,
} from "./helpers";

/** Nobody can ask 99 questions here, so the test writes the count itself. The owner's sign-in never could. */
function haveUsed(accountId: string, messages: number) {
  expect(accountId).toMatch(/^[0-9a-f-]{36}$/);
  const database = "postgresql://postgres:postgres@127.0.0.1:54622/postgres";
  const count = `insert into public.usage (account_id, period_start, messages_used)
    values ('${accountId}', public.current_period_start('${accountId}'), ${messages})`;
  const env = { PATH: process.env.PATH }; // PGHOSTADDR and friends would win over the address
  execFileSync("psql", ["-X", "-v", "ON_ERROR_STOP=1", "-c", count, database], { env });
}

test("the last message is used, visitors get the contact buttons, and the owner sees it and the plans", async ({
  browser,
}, { project }) => {
  test.setTimeout(300_000);
  const page = await newOwner(browser);
  const nothingBlocked = watchForBlocked(page);
  const [account] = (await direct(page, "accounts?select=id")).body;
  const bot = {
    account_id: account.id,
    name: "Plan Help",
    store_name: "Asha Sarees",
    website_url: "https://plan.example",
    allowed_domains: ["plan.example"],
    rules: { whatsappNumber: "+919876543210" },
  };
  const made = await direct(page, "bots", { method: "POST", body: bot });
  expect(made.status).toBe(201);

  await page.goto("/app/bot/knows#add-answer");
  const box = page.getByRole("dialog", { name: "Add an answer" });
  await box.getByLabel("Question").fill("Can I park a bicycle?");
  // The fake AI looks for words of the question.
  await box.getByLabel("Answer").fill("Yes, park it behind the marigold gate.");
  await box.getByRole("button", { name: "Save answer" }).click();
  await expect(box).toBeHidden();
  const row = page.getByRole("listitem").filter({ hasText: "Can I park a bicycle?" });
  await expect(row.getByText("Learned", { exact: true })).toBeVisible({ timeout: 60_000 });

  await page.goto("/app");
  await expect(
    page.getByRole("heading", { name: "Messages left this month: 100 of 100" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "See plans" })).toBeHidden(); // no banner

  haveUsed(account.id, 99);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Messages left this month: 1 of 100" }),
  ).toBeVisible();
  await expect(page.getByText("You're running low on messages")).toBeVisible();
  await checkScreen(page, "home-low", project.name);

  // The owner's website. The chat worker on this computer knows it as localhost.
  const site = createServer((_, response) => {
    response.setHeader("content-type", "text/html; charset=utf-8");
    const phone = '<meta name="viewport" content="width=device-width">';
    const script = `<script src="http://localhost:8787/v1/loader.js" data-bot="${made.body[0].public_key}" async></script>`;
    response.end(`<!doctype html>${phone}<title>Asha Sarees</title><h1>Asha Sarees</h1>${script}`);
  }).listen(0);
  try {
    await once(site, "listening");
    const guest = await visitor(browser);
    await guest.goto(`http://localhost:${(site.address() as AddressInfo).port}/`);
    const chat = await openChat(guest);
    await askBot(chat, "Can I park a bicycle?", "marigold"); // the last one
    const whatsapp = chat.getByRole("link", { name: "Chat on WhatsApp" });
    await expect(whatsapp).toBeHidden();
    await askBot(chat, "Where can I park my bicycle?", "You can ask us directly.");
    await expect(whatsapp).toHaveAttribute("href", "https://wa.me/919876543210");
    await picture(guest, { path: `e2e/screens/${project.name}-messages-used-up.png` });
  } finally {
    site.close();
    site.closeAllConnections();
  }
  expect((await direct(page, "usage?select=messages_used")).body).toEqual([{ messages_used: 100 }]);

  // By itself: this page was open all the time, and asks once a minute.
  await expect(page.getByText("This month's messages are used up")).toBeVisible({
    timeout: 90_000,
  });
  await expect(
    page.getByRole("heading", { name: "Messages left this month: 0 of 100" }),
  ).toBeVisible();
  await expect(page.getByText("You're running low on messages")).toBeHidden();
  await checkScreen(page, "home-used-up", project.name);
  for (const part of await page.locator("main").locator("button, a").all()) {
    expect((await part.boundingBox())?.height, await part.innerHTML()).toBeGreaterThanOrEqual(48);
  }

  // The banner is on the other screens too, and leads to the plans.
  await page.goto("/app/settings");
  await expect(page.getByText("This month's messages are used up")).toBeVisible();
  await checkScreen(page, "settings-plan", project.name);
  await page.getByRole("link", { name: "See plans" }).click();
  await expect(page).toHaveURL(/\/app\/plan$/);
  await expect(page.getByRole("heading", { level: 1, name: "Plan and billing" })).toBeVisible();
  await expect(page.getByText("You're on the Free plan")).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose Starter" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 3 })).toHaveText(["Free", "Starter", "Growth"]);
  const cards = page.locator("main").getByRole("listitem");
  await expect(cards.filter({ hasText: "Your plan" })).toHaveText(/^Free/);
  await expect(cards.last()).toContainText("₹2,499 a month");
  await checkScreen(page, "plan", project.name);
  nothingBlocked();
});
