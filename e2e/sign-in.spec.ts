import { expect, test } from "@playwright/test";
import { checkScreen, invite, linkFor, newEmail, watchForBlocked } from "./helpers";

test("a new owner signs in with the link in the email, on another device", async ({
  page,
  browser,
}, { project }) => {
  const nothingBlocked = watchForBlocked(page);
  const email = newEmail();
  const response = await page.goto("/signin");
  expect(response?.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  await checkScreen(page, "signin", project.name);

  await page.getByLabel("Your email").fill(email);
  // The human check needs a moment; until then the screen says to try again.
  await expect(async () => {
    await page.getByRole("button", { name: "Send me a sign-in link" }).click();
    await expect(page).toHaveURL(/check-email/, { timeout: 2000 });
  }).toPass({ timeout: 30_000 });
  await expect(page.getByText(email)).toBeVisible();
  await checkScreen(page, "check-email", project.name);
  nothingBlocked();

  const other = await browser.newContext();
  const phone = await other.newPage();
  const link = await linkFor(email);
  await phone.goto(link);
  await checkScreen(phone, "confirm", project.name);
  await phone.getByRole("button", { name: "Sign in" }).click();
  await expect(phone).toHaveURL(/\/signin\/password$/, { timeout: 15_000 });

  // The same link again
  await page.goto(link);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("This link didn't work. Please get a new one.")).toBeVisible();
  await other.close();
});

test("an invited owner signs in with a password, after a wrong one", async ({ page }) => {
  const nothingBlocked = watchForBlocked(page);
  const email = newEmail();
  const password = crypto.randomUUID();
  await invite(email, password);
  await page.goto("/signin");
  await page.getByLabel("Your email").fill(email);
  await page.getByLabel("Password").fill("wrong");
  // As above: the human check needs a moment, also the new one after a wrong password.
  await expect(async () => {
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText(/The email or password is wrong/)).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30_000 });
  await page.getByLabel("Password").fill(password);
  await expect(async () => {
    await page.getByLabel("Password").press("Enter", { timeout: 2000 });
    await expect(page).toHaveURL(/\/app/, { timeout: 8000 });
  }).toPass({ timeout: 30_000 });
  await expect(page).toHaveURL(/\/app\/welcome$/, { timeout: 15_000 });
  nothingBlocked();
});

test("the first page", async ({ page }, { project }) => {
  const nothingBlocked = watchForBlocked(page);
  await page.goto("/");
  await checkScreen(page, "first", project.name);
  await page.getByRole("link", { name: "Ask for a place" }).first().click();
  await expect(page).toHaveURL(/\/signup$/);
  nothingBlocked();
});

for (const [path, title] of [
  ["/privacy", "Privacy"],
  ["/terms", "Terms"],
] as const) {
  test(`${title}, for somebody who isn't signed in`, async ({ page }, { project }) => {
    const nothingBlocked = watchForBlocked(page);
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await checkScreen(page, title.toLowerCase(), project.name);
    for (const link of await page.locator("main").getByRole("link").all()) {
      expect((await link.boundingBox())?.height, await link.innerHTML()).toBeGreaterThanOrEqual(48);
    }
    const other = title === "Privacy" ? "Terms" : "Privacy";
    await page.getByRole("link", { name: other }).click();
    await expect(page.getByRole("heading", { level: 1, name: other })).toBeVisible();
    nothingBlocked();
  });
}

test("the page about BellReplyBot, for website owners", async ({ page }, { project }) => {
  const nothingBlocked = watchForBlocked(page);
  await page.goto("/bot");
  await checkScreen(page, "about-bot", project.name);
  nothingBlocked();
});
