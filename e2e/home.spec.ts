import { expect, type Page, test } from "@playwright/test";
import { checkScreen, direct, newOwner, sql, watchForBlocked } from "./helpers";

const soon = { timeout: 15_000 };
/** Midnight in India, 6 days ago: with today these are the last 7 days. */
const since =
  "((date_trunc('day', now() at time zone 'Asia/Kolkata') - interval '6 days') at time zone 'Asia/Kolkata')";

type Bot = { id: string; account_id: string };
/**
 * A chat straight in the database, with one question for each way an answer ended. Nobody can wait 7 days here.
 * `at` is SQL, and `lead` leaves a name.
 */
function addChat(
  bot: Bot,
  at: string,
  outcomes: string[],
  more: { preview?: true; lead?: string },
) {
  const chat = crypto.randomUUID();
  const ids = `'${bot.account_id}', '${bot.id}'`;
  const unknown = outcomes.filter((outcome) => outcome === "not_found").length;
  sql(`insert into public.conversations (id, account_id, bot_id, visitor_id, is_preview, visitor_message_count,
         unanswered_count, started_at, last_message_at)
       values ('${chat}', ${ids}, 'v', ${!!more.preview}, ${outcomes.length}, ${unknown}, ${at}, ${at})`);
  for (const [i, outcome] of outcomes.entries()) {
    sql(`with question as (
           insert into public.messages (account_id, bot_id, conversation_id, role, content, created_at)
           values (${ids}, '${chat}', 'visitor', 'Do you print on cloth, number ${i + 1}?', ${at}) returning id
         )
         insert into public.messages (account_id, bot_id, conversation_id, question_id, role, content, outcome, created_at)
         select ${ids}, '${chat}', id, 'bot', 'Words of the bot', '${outcome}', ${at} from question`);
  }
  if (more.lead) {
    sql(`insert into public.leads (account_id, bot_id, conversation_id, name, phone, consent_text, created_at)
         values (${ids}, '${chat}', '${more.lead}', '+919876543210', 'Yes', ${at})`);
  }
}

/** The chats in this list that an owner would count for the last 7 days, by the times that stand there. */
async function countChats(page: Page, all: number) {
  const times = page.getByRole("list", { name: "Chats" }).locator("time");
  await expect(times).toHaveCount(all, soon);
  const start = Date.parse(sql(`select to_json(${since})#>>'{}'`));
  const shown = await times.evaluateAll((list) =>
    list.map((time) => time.getAttribute("datetime")),
  );
  return shown.filter((time) => Date.parse(time ?? "") >= start).length;
}

test("Home has the first steps, then the numbers that Chats and Enquiries have", async ({
  browser,
}, { project }) => {
  test.setTimeout(240_000);
  const page = await newOwner(browser);
  const nothingBlocked = watchForBlocked(page);
  const [account] = (await direct(page, "accounts?select=id")).body;
  const website_url = "https://home.example";
  const body = {
    account_id: account.id,
    name: "Asha Help",
    store_name: "Asha Prints",
    website_url,
  };
  const made = await direct(page, "bots", { method: "POST", body });
  expect(made.status).toBe(201);
  const bot: Bot = made.body[0];

  // Each tick comes by itself, from what the database knows.
  const step = (name: string) => page.getByRole("link", { name, exact: true });
  await page.goto("/app");
  await expect(page.getByRole("heading", { level: 1, name: "Asha Prints" })).toBeVisible(soon);
  await expect(step("Learn your website")).toBeVisible(soon);
  await expect(step("Add your WhatsApp or email")).toBeVisible();
  sql(`insert into public.sources (account_id, bot_id, type, faq_question, faq_answer, status)
       values ('${bot.account_id}', '${bot.id}', 'faq', 'Q', 'A', 'learned')`);
  addChat(bot, "now()", ["answered", "not_found", "ai_unavailable"], { preview: true });
  await expect(step("Done: It has learned what you added")).toBeVisible(soon);
  await expect(page.getByText("3 of 5 so far")).toBeVisible(soon);
  await checkScreen(page, "home-first-steps", project.name);
  addChat(bot, "now()", ["answered", "answered"], { preview: true });
  const rules = { whatsappNumber: "+919876543210" };
  await direct(page, `bots?id=eq.${bot.id}`, { method: "PATCH", body: { rules } });
  await expect(step("Done: Ask it 5 questions")).toBeVisible(soon);
  await expect(step("Done: Add your WhatsApp or email")).toBeVisible(soon);

  sql(`update public.bots set last_seen_at = now() where id = '${bot.id}'`);
  await expect(page.getByText("No chats in the last 7 days.")).toBeVisible(soon);
  await expect(page.getByText("Live", { exact: true })).toBeVisible();
  await checkScreen(page, "home-no-chats", project.name);

  addChat(bot, "now()", ["answered", "ai_unavailable"], {});
  addChat(bot, "now() - interval '1 hour'", ["not_found", "not_found"], { lead: "New one" });
  addChat(bot, `${since} + interval '1 minute'`, [], { lead: "Only an enquiry" });
  addChat(bot, "now()", [], {}); // somebody only opened it
  addChat(bot, `${since} - interval '1 minute'`, ["not_found"], { lead: "Old one" });
  await page.reload();
  const chats = page.getByRole("link", { name: "3 chats" });
  await expect(chats).toBeVisible(soon);
  await expect(page.getByRole("link", { name: "2 enquiries" })).toBeVisible();
  await expect(page.getByRole("link", { name: "1 couldn't answer" })).toBeVisible();
  await expect(page.getByText(/^Our AI wasn't available.* 1 question in the last/)).toBeVisible();
  await expect(page.getByText('"Do you print on cloth, number 2?"')).toBeVisible();
  await checkScreen(page, "home-week", project.name);
  for (const part of await page.locator("main").locator("button, a").all()) {
    expect((await part.boundingBox())?.height, await part.innerHTML()).toBeGreaterThanOrEqual(48);
  }

  // The owner counts the same in the lists.
  await chats.click();
  expect(await countChats(page, 4)).toBe(3);
  await page.getByText("Couldn't answer", { exact: true }).first().click();
  expect(await countChats(page, 2)).toBe(1);
  await page.goBack();
  await page.getByRole("link", { name: "2 enquiries" }).click();
  await expect(page.getByText("Old one")).toBeVisible(soon);
  await expect(page.getByRole("button", { name: /^Delete / })).toHaveCount(3);

  // "Your bot" is a list. Back leads to it, on the screen and on the phone.
  const row = page.getByRole("main").getByRole("link", { name: "What it knows", exact: true });
  await page.getByRole("link", { name: "Your bot", exact: true }).click();
  await row.click();
  await expect(page.getByRole("heading", { level: 1, name: "What it knows" })).toBeVisible();
  await page.goBack();
  await row.click();
  await page.getByRole("main").getByRole("link", { name: "Your bot", exact: true }).click();
  await expect(row).toBeVisible();
  nothingBlocked();
});
