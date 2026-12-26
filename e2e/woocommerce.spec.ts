import { expect, test } from "@playwright/test";
import { ask, askBot, direct, newOwner, openChat, visitor } from "./helpers";

// By hand only, from .github/workflows/woocommerce.yml, which makes this WordPress.
const wordpress = process.env.WORDPRESS_URL;

test("the button works on a WooCommerce website, after the steps on our screen", async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const page = await newOwner(browser);
  const [account] = (await direct(page, "accounts?select=id")).body;
  const website = { website_url: "https://woo.example", allowed_domains: ["woo.example"] };
  const names = { account_id: account.id, name: "Woo Help", store_name: "Woo" };
  const made = await direct(page, "bots", { method: "POST", body: { ...names, ...website } });
  expect(made.status).toBe(201);
  const answer = {
    sourceId: crypto.randomUUID(),
    question: "Can I park a bicycle?",
    answer: "Yes, park the bicycle behind the marigold gate.", // the fake AI looks for words of the question
  };
  expect(await ask(page, "POST", `/api/bots/${made.body[0].id}/faqs`, answer)).toBe(200);
  await expect(async () => {
    expect((await direct(page, "sources?select=status")).body).toEqual([{ status: "learned" }]);
  }).toPass({ timeout: 60_000 });

  await page.goto("/app/bot/install");
  await page.getByRole("radio", { name: /^I do it myself/ }).check();
  await page.getByRole("tab", { name: "WordPress" }).click();
  const line = await page.locator("code").innerText();

  const guest = await visitor(browser);
  const shop = `${wordpress}/?post_type=product`;
  /** What the page itself shows, and how much room it takes. */
  const look = () =>
    guest.evaluate(() => {
      const { width, height } = document.body.getBoundingClientRect();
      // biome-ignore lint/performance/useDomNodeTextContent: only the words that show
      return { width, height, words: document.body.innerText };
    });
  await guest.goto(shop, { waitUntil: "networkidle" });
  await expect(guest.getByText("Silk saree").first()).toBeVisible();
  const before = await look();

  // As an owner does it, with the plugin that our steps name.
  const admin = await (await browser.newContext()).newPage();
  await admin.goto(`${wordpress}/wp-login.php`);
  await admin.getByLabel("Username or Email Address").fill("admin");
  await admin.locator("#user_pass").fill(process.env.WORDPRESS_PASSWORD ?? "");
  await admin.getByRole("button", { name: "Log In" }).click();
  await expect(admin).toHaveURL(/\/wp-admin\//);
  // Each new plugin first shows a page of its own, once.
  await expect(async () => {
    await admin.goto(`${wordpress}/wp-admin/admin.php?page=wpcode-headers-footers`);
    const box = admin.locator("label[for=ihaf_insert_footer]");
    await expect(box).toHaveText("Footer", { timeout: 3000 });
  }).toPass({ timeout: 60_000 });
  // Pasted, because the editor in this box takes a paste at once. Text that comes in another way it reads only
  // 80 ms later, and a test presses Save before that.
  await admin.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await admin.evaluate((text) => navigator.clipboard.writeText(text), line);
  const editor = admin.locator("#wpcode-global-footer .CodeMirror");
  await editor.click();
  await admin.keyboard.press("ControlOrMeta+V");
  await expect(editor).toContainText(line);
  await admin.getByRole("button", { name: "Save Changes" }).click();
  await expect(admin.getByText("Settings Saved.")).toBeVisible();
  await expect(admin.locator("#ihaf_insert_footer")).toHaveValue(line);
  await admin.screenshot({ path: "e2e/screens/woocommerce-steps.png" });

  await guest.goto(shop, { waitUntil: "networkidle" });
  await expect(guest.getByRole("button", { name: "Open chat" })).toBeVisible();
  expect(await look()).toEqual(before);
  await guest.screenshot({ path: "e2e/screens/woocommerce-shop.png" });
  await guest.getByText("Silk saree").first().click();
  await guest.waitForURL(/product=silk-saree/); // or we would open the chat on the page that is going away
  await expect(guest.getByRole("heading", { name: "Silk saree" }).first()).toBeVisible();
  await askBot(await openChat(guest), "Can I park a bicycle?", "marigold");
  await guest.screenshot({ path: "e2e/screens/woocommerce-product.png" });

  await expect(page.getByRole("heading", { name: "Live on woo.example" })).toBeVisible({
    timeout: 60_000,
  });
});
