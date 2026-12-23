import { expect, type Page, test } from "@playwright/test";
import { checkScreen, direct, mayUse, newOwner, search, watchForBlocked } from "./helpers";

/** Asks our own server from inside this owner's page, as a changed browser could. */
const ask = (page: Page, method: string, path: string, body = {}) =>
  page.evaluate(
    async ([method, path, body]) =>
      (await fetch(path, { method, body: method === "POST" ? body : undefined })).status,
    [method, path, JSON.stringify(body)] as const,
  );

// The made-up business in evals/store: 40 pages, read by the real learning worker with a fake AI.
test("an owner's website is learned, and only they can change what the bot knows", async ({
  browser,
}, { project }) => {
  test.setTimeout(420_000); // pages are read about one a second
  const page = await newOwner(browser);
  const nothingBlocked = watchForBlocked(page);
  await page.getByLabel("Website address").fill("kaveri-crafts.example");
  await mayUse(page).check();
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

test("an owner's answer is learned within a minute, changed and removed, and only by them", async ({
  browser,
}, { project }) => {
  test.setTimeout(300_000);
  const page = await newOwner(browser);
  const nothingBlocked = watchForBlocked(page);
  // There is no such website, so this owner teaches the bot by hand.
  await page.getByLabel("Website address").fill("by-hand.example");
  await mayUse(page).check();
  await page.getByRole("button", { name: "Start learning" }).click();
  const closed = page.getByRole("heading", { name: "We couldn't open your website" });
  await expect(closed).toBeVisible({ timeout: 90_000 });
  await page.getByRole("link", { name: "Add an answer" }).click();

  const box = page.getByRole("dialog", { name: "Add an answer" });
  await box.getByLabel("Question").fill("Can I park a bicycle?");
  await box.getByLabel("Answer").fill("a".repeat(1900));
  await expect(box.getByText("100 letters left")).toBeVisible();
  await checkScreen(page, "add-answer", project.name);
  await box.getByLabel("Answer").fill("Yes, behind the marigold gate.");
  await box.getByRole("button", { name: "Save answer" }).click();
  await expect(box).toBeHidden();
  const row = page.getByRole("listitem").filter({ hasText: "Can I park a bicycle?" });
  await expect(row.getByText("Learned", { exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("1 of the 50 answers in your plan")).toBeVisible();
  await checkScreen(page, "answers", project.name);

  const [bot] = (await direct(page, "bots?select=id")).body;
  const [source] = (await direct(page, "sources?select=id&type=eq.faq")).body;
  expect(await search(bot.id, "marigold")).toEqual(["Yes, behind the marigold gate."]);
  expect(await search(bot.id, "bicycle")).toHaveLength(1); // the question counts too

  // Another owner can neither see, change nor remove it.
  const other = await newOwner(browser);
  const change = { sourceId: source.id, question: "Bad", answer: "Bad" };
  expect((await direct(other, `sources?id=eq.${source.id}`)).body).toEqual([]);
  expect(await ask(other, "POST", `/api/bots/${bot.id}/faqs`, change)).toBe(404);
  expect(await ask(other, "DELETE", `/api/sources/${source.id}`)).toBe(404);

  await row.getByRole("button", { name: /^Change / }).click();
  const changing = page.getByRole("dialog", { name: "Change this answer" });
  await changing.getByLabel("Answer").fill("Yes, next to the jasmine hedge.");
  await changing.getByRole("button", { name: "Save answer" }).click();
  await expect(row.getByText("jasmine")).toBeVisible();
  await expect(row.getByText("Learned", { exact: true })).toBeVisible({ timeout: 60_000 });
  expect(await search(bot.id, "jasmine")).toEqual(["Yes, next to the jasmine hedge."]);
  expect(await search(bot.id, "marigold")).toEqual([]);

  await row.getByRole("button", { name: /^Remove / }).click();
  await page
    .getByRole("dialog", { name: "Remove this answer?" })
    .getByRole("button", { name: "Remove answer" })
    .click();
  await expect(page.getByRole("heading", { name: "No answers yet" })).toBeVisible();
  expect(await search(bot.id, "jasmine")).toEqual([]);
  await checkScreen(page, "answers-empty", project.name);

  // The tabs work with the keyboard.
  await page.getByRole("tab", { name: "Answers" }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("tab", { name: "Pages" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "No pages yet" })).toBeVisible();
  nothingBlocked();
});
