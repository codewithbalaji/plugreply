import { expect, type Page, test } from "@playwright/test";
// The learning worker really opens these websites. Names in .example can never exist, so no test visits a real one.
import { checkScreen, direct, mayUse, newOwner, watchForBlocked } from "./helpers";

async function addWebsite(page: Page, website: string) {
  await page.getByLabel("Website address").fill(website);
  await mayUse(page).check();
  await page.getByRole("button", { name: "Start learning" }).click();
  await expect(page).toHaveURL(/\/app\/setup\/reading$/);
}

// The "Done when" of phase 1.
test("two owners each make a bot, and can't reach the other's", async ({ browser }) => {
  const [a, b] = [await newOwner(browser), await newOwner(browser)];
  await addWebsite(a, "store-a.example");
  await addWebsite(b, "store-b.example");

  const own = await direct(b, "bots?select=*");
  expect(own.body).toHaveLength(1);
  const [botB] = own.body;
  expect(botB).toMatchObject({
    website_url: "https://store-b.example",
    allowed_domains: ["store-b.example"],
  });

  // Store A, calling the Supabase API directly with its own sign-in
  const all = await direct(a, "bots?select=website_url");
  expect(all.body).toEqual([{ website_url: "https://store-a.example" }]);
  expect((await direct(a, `bots?id=eq.${botB.id}`)).body).toEqual([]);
  expect((await direct(a, `accounts?id=eq.${botB.account_id}`)).body).toEqual([]);
  const change = { method: "PATCH", body: { name: "Taken over" } };
  expect((await direct(a, `bots?id=eq.${botB.id}`, change)).body).toEqual([]);
  const add = {
    account_id: botB.account_id,
    name: "Bad",
    store_name: "Bad",
    website_url: "https://bad.in",
  };
  expect((await direct(a, "bots", { method: "POST", body: add })).status).toBe(403);
  expect((await direct(a, `bots?id=eq.${botB.id}`, { method: "DELETE" })).status).toBe(403);
  const upgrade = { method: "PATCH", body: { plan_id: "growth" } };
  expect((await direct(a, `accounts?plan_id=eq.free`, upgrade)).status).toBe(403);

  expect((await direct(b, "bots?select=*")).body).toEqual([botB]);
});

test("two requests at the same moment make one bot on Free", async ({ browser }) => {
  const page = await newOwner(browser);
  const statuses = await page.evaluate(() =>
    Promise.all(
      ["one.example", "two.example"].map(async (website) => {
        const body = JSON.stringify({ website, mayUse: true });
        return (await fetch("/api/bots", { method: "POST", body })).status;
      }),
    ),
  );
  expect(statuses.sort()).toEqual([200, 409]);
  expect((await direct(page, "bots?select=id")).body).toHaveLength(1);
});

test("a bot from before we asked is asked once, and the question can't be skipped", async ({
  browser,
}, { project }) => {
  test.setTimeout(180_000);
  const page = await newOwner(browser);
  // Made straight in the database, as the first bots were. Nothing says that we may read this website.
  const [account] = (await direct(page, "accounts?select=id")).body;
  const website_url = "https://older-bot.example";
  const bot = { account_id: account.id, name: "Old Help", store_name: "Old", website_url };
  const make = (body: object) => direct(page, "bots", { method: "POST", body });
  expect((await make({ ...bot, confirmed_url: website_url })).status).toBe(403);
  const made = await make(bot);
  expect(made.status).toBe(201);
  const change = (body: object) =>
    direct(page, `bots?id=eq.${made.body[0].id}`, { method: "PATCH", body });
  expect((await change({ confirmed_url: website_url })).status).toBe(403);
  expect((await change({ website_url: "https://another.example" })).status).toBe(403);
  const learn = () =>
    page.evaluate(
      async (path) => (await fetch(path, { method: "POST", body: "{}" })).status,
      `/api/bots/${made.body[0].id}/learn`,
    );
  expect(await learn()).toBe(403);

  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Learn your website" })).toBeVisible();
  const start = page.getByRole("button", { name: "Start learning" });
  await start.click();
  await expect(page.getByRole("alert").filter({ hasText: "tick the box first" })).toBeVisible();
  await checkScreen(page, "home-question", project.name);
  const words = page.getByText("This is my website, or I'm allowed to use it for my bot.");
  expect(
    (await page.locator("label").filter({ has: words }).boundingBox())?.height,
  ).toBeGreaterThanOrEqual(48);
  await words.click(); // the words count as part of the box
  await expect(mayUse(page)).toBeChecked();
  await start.click();
  const closed = page.getByRole("heading", { name: "We couldn't open your website" });
  await expect(closed).toBeVisible({ timeout: 90_000 });
  await expect(mayUse(page)).toBeHidden(); // asked once
});

test("every screen, from setup to signing out", async ({ browser }, { project }) => {
  test.setTimeout(300_000);
  const page = await newOwner(browser);
  const nothingBlocked = watchForBlocked(page);
  await expect(page.getByLabel("Website address")).toBeVisible();
  await checkScreen(page, "setup", project.name);
  await page.getByLabel("Website address").fill("my shop");
  await page.getByRole("button", { name: "Start learning" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "like yourbusiness.in" })).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "tick the box first" })).toBeVisible();
  await checkScreen(page, "setup-error", project.name);
  await addWebsite(page, "priyasarees.example");

  // There is no such website. When the lookup itself fails, the worker tries for a minute more.
  const closed = page.getByRole("heading", { name: "We couldn't open your website" });
  await expect(closed).toBeVisible({ timeout: 90_000 });
  await checkScreen(page, "reading-error", project.name);
  await page.getByRole("button", { name: "Change the address" }).click();
  await expect(page.getByLabel("Website address")).toBeVisible();
  await checkScreen(page, "change-address", project.name);
  await page.getByLabel("Website address").fill("priya-silks.example");
  await mayUse(page).check(); // another address asks again
  await page.getByRole("button", { name: "Start learning" }).click();
  await expect(page.getByLabel("Website address")).toBeHidden();
  expect((await direct(page, "bots?select=website_url")).body).toEqual([
    { website_url: "https://priya-silks.example" },
  ]);
  await expect(closed).toBeVisible({ timeout: 90_000 });
  await page.getByRole("link", { name: "Go to Home" }).click();
  await expect(closed).toBeVisible();
  await checkScreen(page, "home-error", project.name);

  const menu = page.getByRole("navigation", { name: "Main" });
  for (const place of ["Chats", "Enquiries", "Your bot", "Settings"]) {
    await menu.getByRole("link", { name: place }).click();
    await expect(page.getByRole("heading", { level: 1, name: place })).toBeVisible();
    await checkScreen(page, place.toLowerCase().replace(" ", "-"), project.name);
  }
  await menu.getByRole("link", { name: "Your bot" }).click();
  await page.getByRole("link", { name: "See what it knows" }).click();
  await expect(page.getByRole("heading", { name: "No pages yet" })).toBeVisible();
  await checkScreen(page, "knows-empty", project.name);
  await menu.getByRole("link", { name: "Settings" }).click();

  await page.getByRole("button", { name: "Sign out everywhere" }).click();
  await expect(page).toHaveURL(/\/signin$/);
  await page.goto("/app");
  await expect(page).toHaveURL(/\/signin$/);
  nothingBlocked();
});

test("a signed-out visitor can't make a bot, start learning or remove a page", async ({
  request,
}) => {
  const id = crypto.randomUUID();
  for (const [method, path, data] of [
    ["POST", "/api/bots", { website: "a.example" }],
    ["POST", `/api/bots/${id}/learn`, {}],
    ["POST", `/api/bots/${id}/faqs`, { question: "Q", answer: "A" }],
    ["DELETE", `/api/sources/${id}`, undefined],
  ] as const) {
    const send = async (origin: string) =>
      (await request.fetch(path, { method, headers: { Origin: origin }, data })).status();
    expect(await send("http://localhost:3000"), path).toBe(401);
    expect(await send("https://evil.example"), path).toBe(403);
  }
});
