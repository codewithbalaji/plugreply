import { expect, type Page, type Route, test } from "@playwright/test";
import { checkScreen, direct, newOwner, watchForBlocked } from "./helpers";

/** Everything to tap on this page is big enough for a finger. */
async function isBig(page: Page) {
  for (const part of await page.locator("main").locator("a, button, summary").all()) {
    expect((await part.boundingBox())?.height, await part.innerHTML()).toBeGreaterThanOrEqual(48);
  }
}
const title = (page: Page, name: string) =>
  expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible({
    timeout: 20_000,
  });

test("an owner gets out of a screen that breaks, and out of an address that doesn't exist", async ({
  browser,
}, { project }) => {
  const page = await newOwner(browser);
  const nothingBlocked = watchForBlocked(page);
  const [account] = (await direct(page, "accounts?select=id")).body;
  const body = {
    account_id: account.id,
    name: "Asha Help",
    store_name: "Asha Sarees",
    website_url: "https://way-out.example",
  };
  expect((await direct(page, "bots", { method: "POST", body })).status).toBe(201);

  // A business name that isn't text. Home can't show that, so React gives up on the page.
  const bots = /\/rest\/v1\/bots\?/;
  const breakIt = async (route: Route) => {
    const response = await route.fetch();
    const found = await response.json();
    const json = Array.isArray(found) ? found.map((bot) => ({ ...bot, store_name: {} })) : found;
    await route.fulfill({ response, json });
  };
  await page.route(bots, breakIt);
  await page.goto("/app");
  await title(page, "This page didn't load");
  await expect(page.getByRole("link", { name: "Go to Home" })).toHaveAttribute("href", "/app");
  await isBig(page);
  await checkScreen(page, "broken", project.name);

  await page.unroute(bots, breakIt);
  await page.getByRole("button", { name: "Try again" }).click();
  await title(page, "Asha Sarees");

  await page.goto("/app/no-such-page");
  await title(page, "This page doesn't exist");
  await page.getByRole("link", { name: "Go to Home" }).click();
  await expect(page).toHaveURL(/\/app$/);
  await title(page, "Asha Sarees");
  nothingBlocked();
});

test("somebody who isn't signed in gets from an unknown address to the first page", async ({
  page,
}, { project }) => {
  const nothingBlocked = watchForBlocked(page);
  await page.goto("/no-such-page");
  await title(page, "This page doesn't exist");
  await expect(page.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/signin");
  await isBig(page);
  await checkScreen(page, "not-found", project.name);
  await page.getByRole("link", { name: "Go to the first page" }).click();
  await title(page, "A website chatbot that answers while you're busy");
  nothingBlocked();
});

test("Help, for somebody who isn't signed in", async ({ page }, { project }) => {
  const nothingBlocked = watchForBlocked(page);
  await page.goto("/signin");
  await page.getByRole("link", { name: "Help", exact: true }).click();
  await expect(page).toHaveURL(/\/help$/);
  await title(page, "Help");
  await isBig(page);
  await checkScreen(page, "help", project.name);

  const learnAgain = page.getByText("You can do that once an hour.");
  await expect(learnAgain).toBeHidden();
  for (const question of await page.locator("main summary").all()) await question.click();
  await expect(learnAgain).toBeVisible();
  await checkScreen(page, "help-open", project.name);
  await expect(page.getByRole("link", { name: /@/ })).toHaveAttribute("href", /^mailto:/);
  nothingBlocked();
});
