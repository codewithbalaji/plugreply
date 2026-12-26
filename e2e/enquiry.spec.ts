import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";
import {
  askBot,
  checkScreen,
  direct,
  newOwner,
  openChat,
  picture,
  sql,
  visitor,
  watchForBlocked,
} from "./helpers";

const question = "Do you deliver to Ladakh?";

test("a visitor leaves a name and number, and the owner sees it, opens the chat and downloads the file", async ({
  browser,
}, { project }) => {
  test.setTimeout(240_000);
  const page = await newOwner(browser);
  const nothingBlocked = watchForBlocked(page);
  // Straight in the database: a bot that has learned nothing can't answer, and then the form comes.
  const [account] = (await direct(page, "accounts?select=id")).body;
  const bot = {
    account_id: account.id,
    name: "Enquiry Help",
    store_name: "Asha Sarees",
    website_url: "https://enquiry.example",
    allowed_domains: ["enquiry.example"],
  };
  const made = await direct(page, "bots", { method: "POST", body: bot });
  expect(made.status).toBe(201);
  // Emails about enquiries need Starter, as the beta businesses have it.
  expect(account.id).toMatch(/^[0-9a-f-]{36}$/);
  sql(`select public.grant_beta('${account.id}', 'starter', now() + interval '1 day')`);

  await page.goto("/app/leads");
  await expect(page.getByRole("heading", { name: "No enquiries yet" })).toBeVisible();
  await page.getByRole("link", { name: "Enquiry settings" }).click();
  await expect(page.getByRole("radio", { name: "Only when it can't answer" })).toBeChecked();
  await expect(page.getByRole("group", { name: "Ask for name and phone" })).toBeInViewport();
  await page.goto("/app/leads");

  // The owner's website. The chat worker on this computer knows it as localhost.
  const site = createServer((_, response) => {
    response.setHeader("content-type", "text/html; charset=utf-8");
    const phone = '<meta name="viewport" content="width=device-width">';
    const script = `<script src="http://localhost:8787/v1/loader.js" data-bot="${made.body[0].public_key}" async></script>`;
    response.end(`<!doctype html>${phone}<title>Asha Sarees</title><h1>Asha Sarees</h1>${script}`);
  }).listen(0);
  try {
    await once(site, "listening");
    const guest = await visitor(browser);
    await guest.goto(`http://localhost:${(site.address() as AddressInfo).port}/`);
    const chat = await openChat(guest);
    await askBot(chat, question, "I'm not sure about that.");
    // Exactly: the form's own name has "phone number" in it too.
    const phoneBox = chat.getByLabel("Phone number", { exact: true });
    const send = chat.getByRole("button", { name: "Send my details" });
    await chat.getByLabel("Name (optional)", { exact: true }).fill("பிரியா, <b>Raman</b>");
    await phoneBox.fill("98765");
    await send.click();
    await expect(
      chat.getByText("Enter all digits. Outside India, start with + and your country code."),
    ).toBeVisible();
    await expect(phoneBox).toBeFocused();
    await picture(guest, { path: `e2e/screens/${project.name}-enquiry-form.png` });
    await phoneBox.fill("+91 98765 43210");
    await send.click();
    await expect(chat.getByText("Thank you. Asha Sarees has your details now.")).toBeVisible();
    await expect(send).toBeHidden();
    // One email to the owner is written in the same step, and nothing of the visitor is in it.
    const emails = sql(
      `select a from public.alerts a where account_id = '${account.id}' and kind = 'new_enquiry'`,
    ).split("\n");
    expect(emails).toHaveLength(1);
    expect(emails[0]).toContain(made.body[0].id);
    expect(emails[0]).not.toMatch(/98765|Raman|பிரியா/);
    // The form doesn't come again in this chat, also after a page change.
    await guest.reload();
    const again = await openChat(guest);
    await expect(again.getByText(question)).toBeVisible();
    await expect(again.getByRole("button", { name: "Send my details" })).toBeHidden();
  } finally {
    site.close();
    site.closeAllConnections();
  }

  const who = "பிரியா, <b>Raman</b>";
  await expect(page.getByText(who)).toBeVisible({ timeout: 10_000 }); // by itself: this page was open
  await expect(page.getByRole("link", { name: "Call 98765 43210" })).toBeVisible();
  await checkScreen(page, "enquiries", project.name);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^enquiries-[\d-]+\.csv$/);
  const text = readFileSync(await file.path(), "utf8");
  expect(text).toContain(`"${who}","98765 43210",""`);
  expect(text).toContain(
    "By sharing, you agree that Asha Sarees may contact you about your question.",
  );

  await page.getByRole("link", { name: `Open chat: ${who}` }).click();
  await expect(page.getByRole("listitem").first()).toContainText(question);
  await expect(page.getByText(who)).toBeVisible();
  nothingBlocked();
});
