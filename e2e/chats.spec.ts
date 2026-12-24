import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";
import {
  askBot,
  checkScreen,
  direct,
  newOwner,
  openChat,
  visitor,
  watchForBlocked,
} from "./helpers";

const question = "Do you deliver to Ladakh? <b>Please</b> tell me";

/** Nobody can wait 24 hours here, so the test makes the chat older itself. The owner's sign-in never could. */
function makeOld(chatId: string) {
  expect(chatId).toMatch(/^[0-9a-f-]{36}$/);
  const database = "postgresql://postgres:postgres@127.0.0.1:54622/postgres";
  const old = `update public.conversations set last_message_at = now() - interval '25 hours' where id = '${chatId}'`;
  const env = { PATH: process.env.PATH }; // PGHOSTADDR and friends would win over the address
  execFileSync("psql", ["-X", "-v", "ON_ERROR_STOP=1", "-c", old, database], { env });
}

test("a visitor's chat shows by itself, and the owner opens, searches and deletes it", async ({
  browser,
}, { project }) => {
  test.setTimeout(240_000);
  const page = await newOwner(browser);
  const nothingBlocked = watchForBlocked(page);
  // Straight in the database: a bot that has learned nothing can't answer, and that is what we need.
  const [account] = (await direct(page, "accounts?select=id")).body;
  const bot = {
    account_id: account.id,
    name: "Chats Help",
    store_name: "Asha Sarees",
    website_url: "https://chats.example",
    allowed_domains: ["chats.example"],
  };
  const made = await direct(page, "bots", { method: "POST", body: bot });
  expect(made.status).toBe(201);

  await page.goto("/app/chats");
  await expect(page.getByRole("heading", { name: "No chats yet" })).toBeVisible();
  await checkScreen(page, "chats-empty", project.name);

  // The owner's website. The chat worker on this computer knows it as localhost.
  const site = createServer((_, response) => {
    response.setHeader("content-type", "text/html; charset=utf-8");
    const phone = '<meta name="viewport" content="width=device-width">';
    const script = `<script src="http://localhost:8787/v1/loader.js" data-bot="${made.body[0].public_key}" async></script>`;
    response.end(`<!doctype html>${phone}<title>Asha Sarees</title><h1>Asha Sarees</h1>${script}`);
  }).listen(0);
  const row = page.getByRole("link", { name: question });
  try {
    await once(site, "listening");
    const guest = await visitor(browser);
    await guest.goto(`http://localhost:${(site.address() as AddressInfo).port}/`);
    // The page itself notes when the chat is there: the answer comes later than the question, and so would we.
    await page.evaluate((words) => {
      const seen = new MutationObserver(() => {
        const links = [...document.querySelectorAll("main a")];
        if (!links.some((link) => link.textContent?.includes(words))) return;
        seen.disconnect();
        Reflect.set(window, "chatSeenAt", Date.now());
      });
      seen.observe(document.body, { childList: true, subtree: true, characterData: true });
    }, question);
    await askBot(await openChat(guest), question, "I'm not sure about that.");
    await expect(row).toBeVisible({ timeout: 10_000 }); // by itself: this page was open all the time
    // Within 5 seconds of being saved. The database is on this computer, so it is the same clock.
    const seenAt = await page.evaluate(() => Number(Reflect.get(window, "chatSeenAt")));
    const [saved] = (await direct(page, "messages?select=created_at&role=eq.visitor")).body;
    expect(seenAt - Date.parse(saved.created_at)).toBeLessThanOrEqual(5000);
  } finally {
    site.close();
    site.closeAllConnections();
  }
  await expect(row.getByText("Couldn't answer")).toBeVisible({ timeout: 10_000 });
  await checkScreen(page, "chats", project.name);

  const search = page.getByLabel("Search your chats");
  await search.fill("nothing like this");
  await expect(page.getByRole("heading", { name: "No chats found" })).toBeVisible();
  await search.fill("LADA");
  await expect(row).toBeVisible();
  await page.getByText("With an enquiry", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "No chats found" })).toBeVisible();
  await page.getByRole("button", { name: "Show all chats" }).click();
  await search.fill("lada");
  await expect(row).toBeVisible();

  await row.click();
  await expect(page.getByRole("listitem")).toHaveCount(2);
  await expect(page.getByRole("listitem").first()).toContainText(question);
  await checkScreen(page, "chat", project.name);
  for (const part of await page.locator("main").locator("button, a").all()) {
    expect((await part.boundingBox())?.height, await part.innerHTML()).toBeGreaterThanOrEqual(48);
  }
  await page.getByRole("button", { name: "Add an answer" }).click();
  await expect(page.getByLabel("Question", { exact: true })).toHaveValue(question);
  await page.getByRole("button", { name: "Not now" }).click();

  await page.getByRole("button", { name: "Delete this chat" }).click();
  await expect(page.getByText(/^You can delete this chat 24 hours after/)).toBeVisible();
  const id = new URL(page.url()).searchParams.get("id") ?? "";
  const path = `conversations?id=eq.${id}&select=id`;
  expect((await direct(page, path, { method: "DELETE" })).body).toEqual([]); // the database refuses too

  // Back, the search is still there.
  await page.getByRole("link", { name: "All chats" }).click();
  await expect(search).toHaveValue("lada");
  makeOld(id);
  await row.click();
  await page.getByRole("button", { name: "Delete this chat" }).click();
  await page.getByRole("button", { name: "Delete chat" }).click();
  await expect(page.getByText("The chat is deleted.")).toBeVisible();
  await expect(row).toBeHidden();
  expect((await direct(page, path)).body).toEqual([]);

  await page.goto(`/app/chats/one?id=${id}`);
  await expect(
    page.getByText("We couldn't find this chat. Old chats are deleted after 14 days."),
  ).toBeVisible();
  nothingBlocked();
});
