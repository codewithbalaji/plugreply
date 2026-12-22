import { expect, type Page, test } from "@playwright/test";
import { checkScreen, direct, newOwner, watchForBlocked } from "./helpers";

async function addWebsite(page: Page, website: string) {
  await page.getByLabel("Website address").fill(website);
  await page.getByRole("button", { name: "Add my website" }).click();
  await expect(
    page.getByRole("heading", { name: `Your bot for ${website} is saved` }),
  ).toBeVisible();
}

// The "Done when" of phase 1.
test("two owners each make a bot, and can't reach the other's", async ({ browser }) => {
  const [a, b] = [await newOwner(browser), await newOwner(browser)];
  await addWebsite(a, "store-a.in");
  await addWebsite(b, "store-b.in");

  const own = await direct(b, "bots?select=*");
  expect(own.body).toHaveLength(1);
  const [botB] = own.body;
  expect(botB).toMatchObject({
    website_url: "https://store-b.in",
    allowed_domains: ["store-b.in"],
  });

  // Store A, calling the Supabase API directly with its own sign-in
  const all = await direct(a, "bots?select=website_url");
  expect(all.body).toEqual([{ website_url: "https://store-a.in" }]);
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
      ["one.in", "two.in"].map(async (website) => {
        const body = JSON.stringify({ website });
        return (await fetch("/api/bots", { method: "POST", body })).status;
      }),
    ),
  );
  expect(statuses.sort()).toEqual([200, 409]);
  expect((await direct(page, "bots?select=id")).body).toHaveLength(1);
});

test("every screen, from setup to signing out", async ({ browser }, { project }) => {
  const page = await newOwner(browser);
  const nothingBlocked = watchForBlocked(page);
  await expect(page.getByLabel("Website address")).toBeVisible();
  await checkScreen(page, "setup", project.name);
  await page.getByLabel("Website address").fill("my shop");
  await page.getByRole("button", { name: "Add my website" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Try yourbusiness.in" })).toBeVisible();
  await checkScreen(page, "setup-error", project.name);
  await addWebsite(page, "priyasarees.in");
  await checkScreen(page, "home", project.name);

  const menu = page.getByRole("navigation", { name: "Main" });
  for (const place of ["Chats", "Leads", "Your bot", "Settings"]) {
    await menu.getByRole("link", { name: place }).click();
    await expect(page.getByRole("heading", { level: 1, name: place })).toBeVisible();
    await checkScreen(page, place.toLowerCase().replace(" ", "-"), project.name);
  }

  await page.getByRole("button", { name: "Sign out everywhere" }).click();
  await expect(page).toHaveURL(/\/signin$/);
  await page.goto("/app");
  await expect(page).toHaveURL(/\/signin$/);
  nothingBlocked();
});

test("a signed-out visitor can't make a bot", async ({ request }) => {
  const send = (origin: string) =>
    request.post("/api/bots", { headers: { Origin: origin }, data: { website: "a.in" } });
  expect((await send("http://localhost:3000")).status()).toBe(401);
  expect((await send("https://evil.example")).status()).toBe(403);
});
