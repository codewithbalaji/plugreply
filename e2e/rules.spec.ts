import { expect, test } from "@playwright/test";
import { checkScreen, direct, newOwner, watchForBlocked } from "./helpers";

test("an owner sets how the bot answers, and only they can", async ({ browser }, { project }) => {
  test.setTimeout(180_000);
  const page = await newOwner(browser);
  const nothingBlocked = watchForBlocked(page);
  // Straight in the database: this screen needs a bot, not a website that was read.
  const [account] = (await direct(page, "accounts?select=id")).body;
  const bot = {
    account_id: account.id,
    name: "Rules Help",
    store_name: "Rules",
    website_url: "https://rules.example",
    rules: { leadMode: "off", later: { kept: true } },
  };
  const made = await direct(page, "bots", { method: "POST", body: bot });
  expect(made.status).toBe(201);
  const path = `bots?id=eq.${made.body[0].id}`;
  const saved = async () => (await direct(page, `${path}&select=rules`)).body[0].rules;

  await page.goto("/app/bot");
  await page.getByRole("link", { name: "How your bot answers" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "How your bot answers" })).toBeVisible();
  await expect(page.getByLabel("Business email")).toHaveValue("");
  await expect(page.getByRole("radio", { name: "Never" })).toBeChecked();
  await checkScreen(page, "rules", project.name);

  const topic = page.getByLabel("Topics to avoid");
  await page.getByText("Polite and formal").click(); // the words count as part of the choice
  await topic.fill("politics");
  await topic.press("Enter");
  await topic.fill("other brands");
  await page.getByRole("button", { name: "Add topic" }).click();
  await expect(topic).toBeFocused();
  await expect(page.getByText("Not saved yet. Press Save.")).toHaveCount(2);
  await page.getByLabel("WhatsApp number").fill("98765");
  await page.getByLabel("Business email").fill("hello@");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByText("Enter all digits. Outside India, start with + and your country code."),
  ).toBeVisible();
  await expect(page.getByLabel("WhatsApp number")).toBeFocused();
  await checkScreen(page, "rules-error", project.name);
  for (const part of await page
    .locator("main")
    .locator("label:has(input), input:not([type=radio]), textarea, button")
    .all()) {
    expect((await part.boundingBox())?.height, await part.innerHTML()).toBeGreaterThanOrEqual(48);
  }

  await page.getByLabel("WhatsApp number").fill("+91 98765 43210");
  await page.getByLabel("Business email").fill("hello@rules.example");
  // Another tab saves another choice, and something that this screen doesn't show.
  const meanwhile = { leadMode: "start", later: { kept: true } };
  await direct(page, path, { method: "PATCH", body: { rules: meanwhile } });
  await page.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByText("Saved. Visitors get the new answers within a minute.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Save" })).toBeFocused();
  const rules = {
    ...meanwhile,
    tone: "formal",
    avoidTopics: ["politics", "other brands"],
    whatsappNumber: "+919876543210",
    contactEmail: "hello@rules.example",
  };
  expect(await saved()).toEqual(rules);
  await expect(page.getByRole("radio", { name: "At the start" })).toBeChecked();
  await checkScreen(page, "rules-saved", project.name);
  await page.getByText("After 3 messages").click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect.poll(saved).toEqual({ ...rules, leadMode: "after_3" });

  await page.reload();
  await expect(page.getByRole("radio", { name: "After 3 messages" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Formal" })).toBeChecked();
  await expect(page.getByRole("listitem")).toHaveText(["politics", "other brands"]);
  await expect(page.getByLabel("WhatsApp number")).toHaveValue("9876543210");
  await expect(page.getByLabel("Business email")).toHaveValue("hello@rules.example");

  // Another owner, calling the Supabase API directly with their own sign-in
  const other = await newOwner(browser);
  expect((await direct(other, `${path}&select=rules`)).body).toEqual([]);
  const change = { method: "PATCH", body: { rules: { contactEmail: "bad@evil.example" } } };
  expect((await direct(other, path, change)).body).toEqual([]);
  expect(await saved()).toEqual({ ...rules, leadMode: "after_3" });
  nothingBlocked();
});
