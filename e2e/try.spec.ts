import { type Browser, expect, type Page, test } from "@playwright/test";
import { ask, checkScreen, direct, newOwner, sql, watchForBlocked } from "./helpers";

const question = "Do you give a guarantee?";
const wrong = "Guarantee of ten years on everything.";
/** Two words of the question are in it, so the fake AI takes this line. The real one decides by itself. */
const right = "Yes, we give a guarantee of one year.";

/** An owner whose bot knows one thing, and that is wrong. No website is read, so it takes seconds. */
async function ownerWithBot(browser: Browser) {
  const page = await newOwner(browser);
  const [account] = (await direct(page, "accounts?select=id")).body;
  const body = {
    account_id: account.id,
    name: "Try Help",
    store_name: "Try Works",
    website_url: "https://try.example",
  };
  const made = await direct(page, "bots", { method: "POST", body });
  expect(made.status).toBe(201);
  const typed = { sourceId: crypto.randomUUID(), question: "The guarantee", answer: wrong };
  expect(await ask(page, "POST", `/api/bots/${made.body[0].id}/faqs`, typed)).toBe(200);
  await learned(page, 1);
  return { page, accountId: account.id as string, botId: made.body[0].id as string };
}
async function learned(page: Page, answers: number) {
  await expect(async () => {
    const { body } = await direct(page, "sources?select=id&type=eq.faq&status=eq.learned");
    expect(body).toHaveLength(answers);
  }).toPass({ timeout: 60_000 });
}

test("an owner asks a ready question, corrects the answer, and asks again", async ({ browser }, {
  project,
}) => {
  test.setTimeout(240_000);
  const { page, accountId, botId } = await ownerWithBot(browser);
  const nothingBlocked = watchForBlocked(page);
  await page.goto("/app/bot/try");
  const chat = page.locator("iframe[title='Try your bot']").contentFrame();
  const button = page.getByRole("button", { name: question, exact: true });
  await expect(button).toBeEnabled({ timeout: 20_000 }); // once the chat is there
  await button.click();
  await expect(chat.getByText(wrong)).toBeVisible({ timeout: 60_000 });

  const correct = page.getByRole("button", { name: "Correct this answer" });
  await expect(correct).toBeVisible();
  await checkScreen(page, "try-correct", project.name);
  for (const part of await page.locator("main").locator("button, a").all()) {
    expect((await part.boundingBox())?.height, await part.innerHTML()).toBeGreaterThanOrEqual(48);
  }
  await correct.click();
  const box = page.getByRole("dialog", { name: "Add an answer" });
  await expect(box.getByLabel("Question", { exact: true })).toHaveValue(question);
  await box.getByLabel("Answer", { exact: true }).fill(right);
  await box.getByRole("button", { name: "Save answer" }).click();
  await expect(page.getByText(/^Saved\. Your bot learns it within a minute\./)).toBeVisible();
  await learned(page, 2);
  await page.getByRole("button", { name: "Ask again" }).click();
  await expect(chat.getByText(right)).toBeVisible({ timeout: 60_000 });
  await expect(chat.getByText(wrong)).toBeHidden(); // a new chat
  expect((await direct(page, "usage?select=messages_used")).body).toEqual([]); // not counted for the month

  // A visitor's chat with an answer that is wrong, put there by hand.
  const own = `'${accountId}', '${botId}'`;
  sql(`with chat as (
      insert into public.conversations (account_id, bot_id, visitor_id)
      values (${own}, 'visitor-1') returning id),
    asked as (
      insert into public.messages (account_id, bot_id, conversation_id, role, content)
      select ${own}, id, 'visitor', 'Is painting included?' from chat returning id, conversation_id)
    insert into public.messages
      (account_id, bot_id, conversation_id, question_id, role, content, outcome)
    select ${own}, conversation_id, id, 'bot', 'Yes, always.', 'answered' from asked`);
  const [visit] = (await direct(page, "conversations?select=id&is_preview=eq.false")).body;
  await page.goto(`/app/chats/one?id=${visit.id}`);
  await correct.click();
  await expect(box.getByLabel("Question", { exact: true })).toHaveValue("Is painting included?");
  await expect(box.getByText(/isn't sent to the visitor in this chat/)).toBeVisible();
  await checkScreen(page, "chat-correct", project.name);
  await box.getByLabel("Answer", { exact: true }).fill("Only for walls.");
  await box.getByRole("button", { name: "Save answer" }).click();
  await expect(page.getByText(/^Saved for the next visitors\./)).toBeVisible();
  await expect(page.getByText("Yes, always.")).toBeVisible(); // what was said stays
  nothingBlocked();
});
