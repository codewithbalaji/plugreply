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
  // Parts that nobody scrolled to yet would be missing in the picture and in the check of the colours.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await checkScreen(page, "first", project.name);
  await page.locator("main").getByRole("link", { name: "Get a free account" }).first().click();
  await expect(page).toHaveURL(/\/signup$/);
  nothingBlocked();
});

test("the first page moves, and everything on it still shows", async ({ page }) => {
  const seen = (of: string) =>
    page.locator(of).evaluateAll((all) => all.map((one) => Number(getComputedStyle(one).opacity)));
  await page.goto("/");
  expect(await seen("h1")).toEqual([1]);
  // It does move: without this the rest would also pass on a page that stands still.
  await expect(page.locator(".chat-in").first()).toHaveCSS("animation-name", "chat-in");
  if (await page.evaluate(() => CSS.supports("animation-timeline: view()"))) {
    expect(await seen(".reveal")).toContain(0);
  }
  await expect.poll(async () => Math.min(...(await seen(".chat-in"))), { timeout: 10_000 }).toBe(1);
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect.poll(async () => Math.min(...(await seen(".reveal")))).toBe(1);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  expect(Math.min(...(await seen(".chat-in, .reveal")))).toBe(1);
});

test("the prices", async ({ page }, { project }) => {
  const nothingBlocked = watchForBlocked(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/pricing");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What a website chatbot costs");
  await checkScreen(page, "pricing", project.name);
  nothingBlocked();
});

test.describe("on the smallest phone", () => {
  test.use({ viewport: { width: 320, height: 640 } });
  test("the menu leads to a part of the page and to another page, and closes", async ({ page }, {
    project,
  }) => {
    const nothingBlocked = watchForBlocked(page);
    await page.goto("/");
    const bar = page.locator("header");
    const button = bar.locator("summary");
    const link = (name: string) => bar.getByRole("link", { name, exact: true });
    await expect(button).toHaveText("Menu");
    await expect(link("Prices")).toBeHidden();
    await button.click();
    // As above: half-faded parts of the page would count as bad colours. And while the menu slides open, 48 px measure
    // as 47.99998.
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const name of ["How it works", "Why BellReply", "Prices", "Help", "Sign in"]) {
      expect((await link(name).boundingBox())?.height, name).toBeGreaterThanOrEqual(48);
    }
    await checkScreen(page, "site-menu", project.name);
    await page.emulateMedia({ reducedMotion: "no-preference" });

    // The panel lies above the page: else something else would get this tap, and the test would stop here.
    await link("Why BellReply").click();
    await expect(page).toHaveURL(/\/#why$/);
    await expect(link("Why BellReply")).toBeHidden();
    // The part begins right under the bar, which is still there.
    const top = (of: string) =>
      page.locator(of).evaluate((one) => Math.round(one.getBoundingClientRect().top));
    await expect.poll(async () => Math.abs((await top("#why")) - 64)).toBeLessThanOrEqual(1);
    expect(await top("header")).toBe(0);

    await button.click();
    await expect(link("Prices")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(link("Prices")).toBeHidden();
    await expect(button).toBeFocused();

    await button.click();
    await link("Prices").click();
    await expect(page).toHaveURL(/\/pricing$/);
    await expect(link("Prices")).toBeHidden();
    await button.click();
    await expect(link("Prices")).toHaveAttribute("aria-current", "page");
    nothingBlocked();
  });
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });
  test("the menu opens on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.locator("header summary").click();
    await page.locator("header").getByRole("link", { name: "Help", exact: true }).click();
    await expect(page).toHaveURL(/\/help$/);
  });
  test("everything on the first page shows at once", async ({ page }) => {
    await page.goto("/");
    for (const part of await page.locator(".chat-in, .reveal").all()) {
      await expect(part).toHaveCSS("opacity", "1");
    }
  });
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
    // The same link is also at the end of the page.
    await page
      .getByRole("navigation", { name: "Privacy and terms" })
      .getByRole("link", { name: other })
      .click();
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
