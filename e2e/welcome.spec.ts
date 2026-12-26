import { expect, type Page, test } from "@playwright/test";
import {
  acceptTerms,
  ask,
  checkScreen,
  direct,
  mayUse,
  newEmail,
  signedUp,
  sql,
  watchForBlocked,
} from "./helpers";

const soon = { timeout: 15_000 };
const box = (page: Page, name: string) => page.getByRole("checkbox", { name });
const byEmail = (page: Page) => box(page, "BellReply may email me tips and offers.");
const onWhatsapp = (page: Page) => box(page, "BellReply may send me tips and offers on WhatsApp.");
const number = (page: Page) => page.getByLabel("Your WhatsApp number");
const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
const title = (page: Page, name: string) =>
  expect(page.getByRole("heading", { level: 1, name })).toBeVisible(soon);

/** Everything to tap is big enough for a thumb. For a box to tick, its words count too. */
async function areBig(page: Page) {
  const all = "button, a, select, input:not([type=checkbox], [type=hidden]), label:has(input)";
  for (const one of await page.locator("main").locator(all).all()) {
    expect((await one.boundingBox())?.height, await one.innerHTML()).toBeGreaterThanOrEqual(48);
  }
}

test("a new owner answers the questions, waits, and is let in", async ({ browser }, {
  project,
}) => {
  test.setTimeout(300_000);
  const email = newEmail();
  const page = await signedUp(browser, email);
  const nothingBlocked = watchForBlocked(page);
  await title(page, "Welcome! Three quick questions");
  await expect(page.getByRole("checkbox")).toHaveCount(4);
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await expect(number(page)).toBeHidden();
  await expect(page.getByText(`You're signed in as ${email}`)).toBeVisible();
  await checkScreen(page, "welcome", project.name);
  await areBig(page);
  await page.goto("/app/settings"); // not before the questions
  await expect(page).toHaveURL(/\/app\/welcome$/, soon);

  // Everything that is missing, at once.
  await onWhatsapp(page).check();
  await number(page).fill("12345");
  await press(page, "Go on");
  await expect(page.locator("main").getByRole("alert")).toHaveText([
    "Type your website, or tick that you don't have one yet.",
    "Please tick this box to go on.",
    "Enter all digits of your WhatsApp number. Outside India, start with + and your country code.",
  ]);
  await expect(page.getByLabel("Your website")).toBeFocused();
  await checkScreen(page, "welcome-errors", project.name);
  await areBig(page);

  // In tests everybody is let in at once, so this one is put back on the list.
  const [account] = (await direct(page, "accounts?select=id")).body;
  sql(`update public.accounts set let_in_at = null where id = '${account.id}'`);
  await page.getByLabel("Your website").fill("kaveri-crafts.example");
  await page.getByLabel("Kind of business").selectOption({ label: "Clinic or health" });
  await page.getByLabel("How did you hear of us?").selectOption({ label: "Google" });
  await acceptTerms(page).check();
  await number(page).fill("98765 43210");
  await press(page, "Go on");
  await title(page, "We can't take clinics, schools and coaching centres yet.");
  await checkScreen(page, "waiting-clinic", project.name);
  await areBig(page);

  await press(page, "Change my answers");
  await title(page, "Change your answers");
  await expect(page.getByLabel("Your website")).toHaveValue("kaveri-crafts.example");
  await checkScreen(page, "waiting-answers", project.name);
  await areBig(page);
  await box(page, "I don't have one yet").check();
  await page.getByLabel("Kind of business").selectOption("");
  await press(page, "Save my answers");
  await title(page, "BellReply works on a website.");
  await checkScreen(page, "waiting-no-website", project.name);

  await press(page, "Change my answers");
  await page.getByLabel("Your website").fill("kaveri-crafts.example");
  await expect(box(page, "I don't have one yet")).not.toBeChecked();
  await press(page, "Save my answers");
  await title(page, "Your account is ready. Now it's our turn.");
  await checkScreen(page, "waiting", project.name);
  await areBig(page);

  // No other address opens anything, and our server makes no bot either.
  await page.goto("/app/plan");
  await title(page, "Your account is ready. Now it's our turn.");
  expect(
    await ask(page, "POST", "/api/bots", { website: "kaveri-crafts.example", mayUse: true }),
  ).toBe(403);
  expect((await direct(page, "bots?select=id")).body).toEqual([]);

  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "News and offers" })).toBeVisible(soon);
  await expect(page.getByText("Your number for this: 98765 43210")).toBeVisible();
  await expect(byEmail(page)).not.toBeChecked();
  await checkScreen(page, "settings-waiting", project.name);

  sql(`select public.let_in('${email}')`);
  await page.goto("/app");
  await expect(page).toHaveURL(/\/app\/setup$/, soon);
  await expect(page.getByLabel("Website address")).toHaveValue("kaveri-crafts.example");
  await expect(mayUse(page)).not.toBeChecked();
  await checkScreen(page, "setup-website-known", project.name);
  nothingBlocked();
});

test("somebody with the wrong email can sign out on the welcome page", async ({ browser }) => {
  const page = await signedUp(browser);
  await press(page, "Sign out everywhere");
  await expect(page).toHaveURL(/\/signin$/, soon);
  await page.goto("/app/welcome");
  await expect(page).toHaveURL(/\/signin$/, soon);
});

test("an owner with a bot is through in two taps, and gives and takes back a yes in Settings", async ({
  browser,
}, { project }) => {
  test.setTimeout(180_000);
  const page = await signedUp(browser);
  const nothingBlocked = watchForBlocked(page);
  await title(page, "Welcome! Three quick questions");
  // Like the owners from before this page: a bot, made straight in the database, and no answers yet.
  const [account] = (await direct(page, "accounts?select=id")).body;
  const website_url = "https://asha-welcome.example";
  const body = { account_id: account.id, name: "Asha Help", store_name: "Asha", website_url };
  expect((await direct(page, "bots", { method: "POST", body })).status).toBe(201);
  await page.goto("/app");
  await title(page, "Welcome! Two quick questions");
  await expect(page.getByLabel("Your website")).toBeHidden();
  await checkScreen(page, "welcome-with-bot", project.name);
  await acceptTerms(page).check();
  await press(page, "Go on");
  await title(page, "Asha");
  await page.goto("/app/welcome"); // only once
  await title(page, "Asha");

  await page.getByRole("link", { name: "Settings" }).click();
  await byEmail(page).click();
  await expect(page.getByText(/^You said yes on \d+ \w+ \d{4}\.$/)).toBeVisible(soon);
  await onWhatsapp(page).check();
  await press(page, "Save number");
  await expect(
    page.getByText(
      "Enter all digits of your WhatsApp number. Outside India, start with + and your country code.",
    ),
  ).toBeVisible();
  await expect(number(page)).toBeFocused();
  await checkScreen(page, "settings-news-number", project.name);
  await areBig(page);
  await number(page).fill("+91 98765 43210");
  await press(page, "Save number");
  await expect(page.getByText("Your number for this: 98765 43210")).toBeVisible(soon);
  await checkScreen(page, "settings-news", project.name);
  await page.reload();
  await expect(byEmail(page)).toBeChecked(soon);
  await expect(onWhatsapp(page)).toBeChecked();

  // One tap each, and the number is gone.
  await byEmail(page).click();
  await onWhatsapp(page).click();
  // "You said yes" is gone already while it saves.
  await expect(page.getByText(/^(You said yes|Saving)/)).toHaveCount(0, soon);
  expect((await direct(page, "welcome_answers?select=whatsapp")).body).toEqual([
    { whatsapp: null },
  ]);
  await page.reload();
  await expect(page.getByRole("heading", { name: "News and offers" })).toBeVisible(soon);
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
  nothingBlocked();
});
