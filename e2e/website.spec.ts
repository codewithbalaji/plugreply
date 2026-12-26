import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";
import {
  askBot,
  checkScreen,
  direct,
  mayUse,
  newOwner,
  openChat,
  visitor,
  watchForBlocked,
} from "./helpers";

// All its words are in one line of the made-up shop's page about shipping, so the fake AI answers with that line.
const question = "Is the brass packed in bubble sheet and double boxes?";
const answer = "waterproof cover";
const shipping = "https://kaveri-crafts.example/pages/shipping";

test("a new owner tries the bot, makes it theirs and adds it to a website, a visitor asks, and the owner sees Live", async ({
  browser,
}, { project }) => {
  test.setTimeout(480_000); // pages are read about one a second
  const page = await newOwner(browser);
  const nothingBlocked = watchForBlocked(page);
  await page.getByLabel("Website address").fill("kaveri-crafts.example");
  await mayUse(page).check();
  await page.getByRole("button", { name: "Start learning" }).click();

  // The bot can be tried while it is still reading the other pages.
  const known = `sources?select=id&status=eq.learned&url=eq.${shipping}`;
  await expect(async () => {
    expect((await direct(page, known)).body).toHaveLength(1);
  }).toPass({ timeout: 240_000 });
  await page.getByRole("link", { name: "Try your bot" }).click();
  const tryOut = page.locator("iframe[title='Try your bot']").contentFrame();
  await expect(tryOut.getByText("Hi! How can I help you?")).toBeVisible({ timeout: 20_000 });
  await askBot(tryOut, question, answer);
  await checkScreen(page, "try", project.name);
  const [chat] = (await direct(page, "conversations?select=is_preview")).body;
  expect(chat).toEqual({ is_preview: true });
  expect((await direct(page, "usage?select=messages_used")).body).toEqual([]); // not counted for the month

  // Step 2 of setup is filled in already, with the name that learning found on the website.
  await page.goto("/app/setup/reading");
  await page.getByRole("link", { name: "Next: make it yours" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Make it yours" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /^(Reading your website: |Your bot has learned )/ }),
  ).toBeVisible();
  await expect(page.getByLabel("Business name")).toHaveValue("Kaveri Crafts");
  const preview = page.locator("iframe[title='Preview of your chat']").contentFrame();
  await expect(preview.getByRole("heading", { name: "Kaveri Crafts Help" })).toBeVisible({
    timeout: 20_000,
  });
  await checkScreen(page, "setup-look", project.name);
  const next = page.getByRole("button", { name: "Next: add to your website" });
  // Visitors see these two, so nothing fills them in but the owner.
  await expect(page.getByLabel("WhatsApp number")).toHaveValue("");
  await expect(page.getByLabel("Business email")).toHaveValue("");
  await page.getByLabel("Business name").fill("Kaveri");
  await page.getByLabel("WhatsApp number").fill("98765");
  await next.click();
  await expect(
    page.getByText("Enter all digits. Outside India, start with + and your country code."),
  ).toBeVisible();
  await expect(page.getByLabel("WhatsApp number")).toBeFocused();
  await page.getByLabel("WhatsApp number").fill("98765 43210");
  await next.click();
  await expect(page).toHaveURL(/\/app\/setup\/install$/);
  await page.goBack();
  await expect(page.getByLabel("Business name")).toHaveValue("Kaveri"); // saved
  await expect(page.getByLabel("WhatsApp number")).toHaveValue("9876543210");
  const [saved] = (await direct(page, "bots?select=name,store_name,rules")).body;
  expect(saved).toMatchObject({
    name: "Kaveri Help",
    store_name: "Kaveri",
    rules: { whatsappNumber: "+919876543210" },
  });
  await page.getByRole("link", { name: "Later", exact: true }).click();

  // Step 3 asks who does it, and shows only the steps for that.
  const somebodyElse = page.getByRole("radio", { name: /^Somebody else/ });
  const myself = page.getByRole("radio", { name: /^I do it myself/ });
  const send = page.getByRole("link", { name: "Send on WhatsApp" });
  await expect(somebodyElse).not.toBeChecked();
  await expect(page.locator("code")).toBeHidden();
  await checkScreen(page, "setup-install", project.name);
  await somebodyElse.check();
  await expect(send).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=.*kaveri-crafts\.example/);
  await expect(page.locator("code")).toBeHidden();
  await checkScreen(page, "setup-install-other", project.name);
  await myself.check();
  await expect(send).toBeHidden();
  await expect(page.locator("code")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "We haven't seen your button yet" }),
  ).toBeVisible();
  await checkScreen(page, "setup-install-myself", project.name);
  await page.getByRole("link", { name: "I'll do it later" }).click();
  await expect(page.getByRole("heading", { name: "First steps" })).toBeVisible();
  await page.getByRole("link", { name: "Add it to your website" }).click();
  await myself.check();
  for (const kind of ["WordPress", "Other", "Shopify"]) {
    await page.getByRole("tab", { name: kind }).click();
    await checkScreen(page, `install-${kind.toLowerCase()}`, project.name);
  }
  for (const part of await page
    .locator("main")
    .locator("label:has(input), input:not([type=radio]), button, a")
    .all()) {
    expect((await part.boundingBox())?.height, await part.innerHTML()).toBeGreaterThanOrEqual(48);
  }

  // Three addresses at most, and always one, also for somebody who asks the database directly.
  const added = page.getByRole("listitem").filter({ hasText: "blog.kaveri-crafts.example" });
  await page.getByLabel("Another website address").fill("https://www.blog.kaveri-crafts.example/x");
  await page.getByRole("button", { name: "Add address" }).click();
  await expect(added).toBeVisible();
  await page.getByRole("button", { name: "Remove blog.kaveri-crafts.example" }).click();
  await expect(added).toBeHidden();
  const [bot] = (await direct(page, "bots?select=id,allowed_domains")).body;
  expect(bot.allowed_domains).toEqual(["kaveri-crafts.example"]);
  const change = { method: "PATCH", body: { allowed_domains: [] } };
  const refused = await direct(page, `bots?id=eq.${bot.id}`, change);
  expect([refused.status, refused.body.message]).toEqual([400, "LAST_WEBSITE"]);

  const line = await page.locator("code").innerText();
  if (project.name === "desktop") {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.getByRole("button", { name: "Copy the line" }).click();
    await expect(page.getByText("Copied. Now paste it into your website.")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(line);
  }

  // The owner's website. The chat worker on this computer knows it as localhost, and knows no other name of it.
  const site = createServer((_, response) => {
    response.setHeader("content-type", "text/html; charset=utf-8");
    const phone = '<meta name="viewport" content="width=device-width">';
    response.end(
      `<!doctype html>${phone}<title>Kaveri Crafts</title><h1>Kaveri Crafts</h1>${line}`,
    );
  }).listen(0);
  try {
    await once(site, "listening");
    const { port } = site.address() as AddressInfo;

    const stranger = await visitor(browser);
    const warned = stranger.waitForEvent("console", (message) =>
      message.text().includes("the chat can't open on this page"),
    );
    await stranger.goto(`http://127.0.0.2:${port}/`);
    await warned;
    await expect(stranger.locator("bellreply-chat")).toHaveCount(0);
    expect((await direct(page, "bots?select=last_seen_at")).body).toEqual([{ last_seen_at: null }]);

    const guest = await visitor(browser);
    await guest.goto(`http://localhost:${port}/`);
    const chatWindow = await openChat(guest);
    await askBot(chatWindow, question, answer);
    if (project.name === "phone") {
      const whole = { x: 0, y: 0, width: guest.viewportSize()?.width };
      expect(await guest.locator("bellreply-chat iframe").boundingBox()).toMatchObject(whole);
    }
    await guest.screenshot({ path: `e2e/screens/${project.name}-visitor.png` });
    expect((await direct(page, "usage?select=messages_used")).body).toEqual([{ messages_used: 1 }]);
  } finally {
    site.close();
    site.closeAllConnections();
  }

  // By itself: this page was open all the time.
  await expect(page.getByRole("heading", { name: "Live on kaveri-crafts.example" })).toBeVisible({
    timeout: 60_000,
  });
  await checkScreen(page, "install-live", project.name);
  await page.goto("/app");
  await expect(page.getByText("Live", { exact: true })).toBeVisible();
  // The visitor's chat. The owner's own from the start of this test isn't in it.
  await expect(page.getByRole("link", { name: "1 chat", exact: true })).toBeVisible();
  await checkScreen(page, "home-live", project.name);
  nothingBlocked();
});
