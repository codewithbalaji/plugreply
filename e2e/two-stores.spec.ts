import { expect, type Page, test } from "@playwright/test";
// The learning worker really opens these websites. Names in .example can never exist, so no test visits a real one.
import { checkScreen, direct, newOwner, watchForBlocked } from "./helpers";

async function addWebsite(page: Page, website: string) {
  await page.getByLabel("Website address").fill(website);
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
        const body = JSON.stringify({ website });
        return (await fetch("/api/bots", { method: "POST", body })).status;
      }),
    ),
  );
  expect(statuses.sort()).toEqual([200, 409]);
  expect((await direct(page, "bots?select=id")).body).toHaveLength(1);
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
