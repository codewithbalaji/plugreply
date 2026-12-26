import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  ask,
  auth,
  checkScreen,
  linkFor,
  mails,
  newEmail,
  newOwner,
  pressUntil,
  watchForBlocked,
  withPassword,
} from "./helpers";

const soon = { timeout: 15_000 };

test("somebody new makes an account and chooses a password, on another device", async ({
  page,
  browser,
}, { project }) => {
  test.setTimeout(180_000);
  const nothingBlocked = watchForBlocked(page);
  const email = newEmail();
  await page.goto("/signin");
  await page.getByRole("link", { name: "New here? Make an account" }).click();
  await expect(page.getByRole("heading", { name: "Make your account" })).toBeVisible();
  await checkScreen(page, "signup", project.name);
  await page.getByLabel("Your email").fill(email);
  await pressUntil(page, "Send me the link", () =>
    expect(page).toHaveURL(/check-email/, { timeout: 2000 }),
  );
  await expect(page.getByText(`We've sent a link to ${email}. Tap it to go on.`)).toBeVisible();
  await checkScreen(page, "signup-check-email", project.name);
  nothingBlocked();

  const phone = await (await browser.newContext()).newPage();
  const nothingBlockedThere = watchForBlocked(phone);
  await phone.goto(await linkFor(email));
  await phone.getByRole("button", { name: "Sign in" }).click();
  await expect(phone).toHaveURL(/\/signin\/password$/, soon);
  const field = phone.getByLabel("New password");
  const save = phone.getByRole("button", { name: "Save password" });
  await checkScreen(phone, "password", project.name);
  await field.fill("short");
  await save.click();
  await expect(phone.getByText("Use at least 10 letters or numbers.")).toBeVisible();

  // Only Chromium lets a test answer for another server when the browser asks for permission first (Add-Padding). On the
  // phone the last password goes to the real list. Without an answer from there it is saved too.
  if (project.name === "desktop") {
    const stolen = "a well known one";
    const scrambled = createHash("sha1").update(stolen).digest("hex").toUpperCase();
    const list = `https://api.pwnedpasswords.com/range/${scrambled.slice(0, 5)}`;
    await phone.route(list, (route) =>
      route.fulfill({
        headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" },
        body: `${scrambled.slice(5)}:12`,
      }),
    );
    await field.fill(stolen);
    await save.click();
    await expect(phone.getByText(/it was stolen from another website/)).toBeVisible(soon);
    await phone.unroute(list);
    await phone.route("https://api.pwnedpasswords.com/**", (route) => route.abort());
  }
  await checkScreen(phone, "password-refused", project.name);
  for (const one of await phone.locator("main").locator("button, a, input:visible").all()) {
    expect((await one.boundingBox())?.height, await one.innerHTML()).toBeGreaterThanOrEqual(48);
  }
  const password = crypto.randomUUID();
  await field.fill(password);
  await save.click();
  await expect(phone).toHaveURL(/\/app\/welcome$/, soon);
  expect((await withPassword(email, password)).status).toBe(200);
  nothingBlockedThere();
});

test("somebody who has an account reads the same words, and the link signs them in", async ({
  page,
  browser,
}) => {
  const email = newEmail();
  await newOwner(browser, email); // said "Not now" to a password
  const before = await linkFor(email);
  await page.goto("/signup");
  await page.getByLabel("Your email").fill(email);
  await pressUntil(page, "Send me the link", () =>
    expect(page).toHaveURL(/check-email/, { timeout: 2000 }),
  );
  await expect(page.getByText(`We've sent a link to ${email}. Tap it to go on.`)).toBeVisible();
  await page.goto(await linkFor(email, before));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/app\/setup$/, soon);
});

test("a forgotten password: a new one, and the other devices are signed out", async ({
  page,
  browser,
}, { project }) => {
  test.setTimeout(180_000);
  const nothingBlocked = watchForBlocked(page);
  const [email, unknown] = [newEmail(), newEmail()];
  const other = await newOwner(browser, email);
  const old = await linkFor(email);
  for (const address of [unknown, email]) {
    await page.goto("/signin");
    await page.getByLabel("Your email").fill(address);
    await pressUntil(page, "Forgot password?", () =>
      expect(page).toHaveURL(/check-email/, { timeout: 2000 }),
    );
    await expect(page.getByText(`If there is an account for ${address}, we've`)).toBeVisible();
  }
  await checkScreen(page, "forgot-check-email", project.name);
  expect(await mails(unknown)).toEqual([]);

  const link = await linkFor(email, old);
  await page.goto(link);
  await expect(page.getByText("Tap the button to choose your password.")).toBeVisible();
  await page.getByRole("button", { name: "Choose a password" }).click();
  await expect(page).toHaveURL(/\/signin\/password$/, soon);
  const password = crypto.randomUUID();
  await page.getByLabel("New password").fill(password);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByText(/^Your password is saved\./)).toBeVisible(soon);
  await checkScreen(page, "password-saved", project.name);
  expect((await mails(email))[0]).toContain("Your account has a new password");

  // Our server asks Supabase about each sign-in, so there the other device is out at once.
  const bot = { website: "kaveri-crafts.example", mayUse: true };
  expect(await ask(other, "POST", "/api/bots", bot)).toBe(401);
  expect((await withPassword(email, password)).status).toBe(200);

  // Again, from Settings. The same link never works twice.
  await page.getByRole("link", { name: "Go to PlugReply" }).click();
  await expect(page).toHaveURL(/\/app\/setup$/, soon);
  await page.goto("/app/settings");
  await expect(page.getByRole("button", { name: "Change password" })).toBeVisible(soon);
  await pressUntil(page, "Change password", () =>
    expect(page.getByText(`We've sent a link to ${email}.`)).toBeVisible({ timeout: 2000 }),
  );
  await linkFor(email, link);
  const again = new URLSearchParams(new URL(link).hash.slice(1)).get("token_hash");
  expect((await auth("verify", { type: "email", token_hash: again })).status).toBe(403);
  nothingBlocked();
});
