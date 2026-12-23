import { expect, type Page, test } from "@playwright/test";
import { checkScreen, direct, newOwner, watchForBlocked } from "./helpers";

/** Asks our own server from inside this owner's page, as a changed browser could. */
const ask = (page: Page, method: string, path: string) =>
  page.evaluate(
    async ([method, path]) =>
      (await fetch(path, { method, body: method === "POST" ? "{}" : undefined })).status,
    [method, path] as const,
  );

// The made-up business in evals/store: 40 pages, read by the real learning worker with a fake AI.
test("an owner's website is learned, and only they can change what the bot knows", async ({
  browser,
}, { project }) => {
  test.setTimeout(420_000); // pages are read about one a second
  const page = await newOwner(browser);
  const nothingBlocked = watchForBlocked(page);
  await page.getByLabel("Website address").fill("kaveri-crafts.example");
  await page.getByRole("button", { name: "Start learning" }).click();
  await expect(page.getByText(/^Reading your website: \d+ of 40 pages$/)).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByRole("heading", { name: "Newest pages" })).toBeVisible();
  await checkScreen(page, "reading", project.name);

  // The owner can leave. Reading goes on.
  await page.getByRole("link", { name: "Go to Home" }).click();
  await expect(page.getByRole("heading", { name: "Your bot has learned 40 pages" })).toBeVisible({
    timeout: 240_000,
  });
  await checkScreen(page, "home", project.name);

  await page.getByRole("link", { name: "See what it knows" }).click();
  await expect(page.getByText("40 of the 50 pages in your plan")).toBeVisible();
  await expect(page.getByText("Learned", { exact: true })).toHaveCount(40);
  await checkScreen(page, "knows", project.name);
  await page.getByRole("button", { name: "Learn again" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Please try later" })).toBeVisible();

  // Another owner can neither see, remove nor learn it.
  const other = await newOwner(browser);
  const shipping = "https://kaveri-crafts.example/pages/shipping";
  const [source] = (await direct(page, `sources?select=id,bot_id&url=eq.${shipping}`)).body;
  expect((await direct(other, `sources?id=eq.${source.id}`)).body).toEqual([]);
  expect((await direct(other, `jobs?bot_id=eq.${source.bot_id}`)).body).toEqual([]);
  expect(await ask(other, "DELETE", `/api/sources/${source.id}`)).toBe(404);
  expect(await ask(other, "POST", `/api/bots/${source.bot_id}/learn`)).toBe(404);

  const row = page.getByRole("listitem").filter({ hasText: shipping });
  const remove = row.getByRole("button", { name: /^Remove / });
  const box = page.getByRole("dialog", { name: "Remove this page?" });
  await remove.click();
  await checkScreen(page, "remove-page", project.name);
  await page.keyboard.press("Escape");
  await expect(box).toBeHidden();
  await remove.click();
  await box.getByRole("button", { name: "Remove page" }).click();
  await expect(row).toBeHidden();
  await expect(page.getByText("39 of the 50 pages in your plan")).toBeVisible();
  await page.reload();
  await expect(page.getByText("39 of the 50 pages in your plan")).toBeVisible();
  await expect(row).toBeHidden();
  nothingBlocked();
});
