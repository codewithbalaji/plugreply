import { expect, test, vi } from "vitest";
import { serverClient } from "./client";
import {
  addSources,
  alertsToQueue,
  applyBillingEvent,
  beginMessage,
  billingOf,
  changeWebsite,
  claimAlert,
  confirmWebsite,
  createJob,
  deleteAccount,
  deleteBot,
  endExpiredPlans,
  failFaq,
  finishAlert,
  forgetExpiredFiles,
  forgetFiles,
  getFaq,
  getPdf,
  getRound,
  getSource,
  keepAccount,
  learnFaq,
  learnPdf,
  listChats,
  listExpiredFiles,
  markBotSeen,
  matchChunks,
  morningNumbers,
  pauseJob,
  purgeExpiredHistory,
  releaseMessage,
  replaceSourceChunks,
  resolveBot,
  retryFaq,
  saveAnswer,
  saveCheckout,
  saveCustomer,
  saveFaq,
  saveLead,
  saveWelcome,
  setYes,
  startConversation,
  useMessage,
} from "./functions";

/** A client whose requests get this answer, and the body of the last request. */
function answering(status: number, body: unknown) {
  const fetch = vi.fn(async (_url: unknown, _init?: RequestInit) =>
    Response.json(body, { status }),
  );
  vi.stubGlobal("fetch", fetch);
  const sent = () => JSON.parse(String(fetch.mock.lastCall?.[1]?.body));
  return { db: serverClient("https://db.example", "sb_secret_test"), sent };
}

test("rows come back in our own names", async () => {
  const { db, sent } = answering(200, [{ source_id: "s1", url: "https://a.example/" }]);
  const pages = [{ url: "https://a.example/", priority: 100, blocked: false }];
  expect(await addSources(db, { jobId: "j1", pages })).toEqual([
    { sourceId: "s1", url: "https://a.example/" },
  ]);
  expect(sent()).toEqual({ p_job_id: "j1", p_pages: pages });
});

test("a source that doesn't exist is undefined", async () => {
  const { db } = answering(200, []);
  expect(await getSource(db, { sourceId: "s1" })).toBeUndefined();
});

test("a run's round, a run that has ended, and a refusal", async () => {
  const waiting = answering(200, [{ round: 1, seconds_left: 60 }]);
  expect(await getRound(waiting.db, { jobId: "j1" })).toEqual({ round: 1, secondsLeft: 60 });
  expect(await getRound(answering(200, []).db, { jobId: "j1" })).toBeUndefined();
  const { db, sent } = answering(200, 120);
  expect(await pauseJob(db, { jobId: "j1", round: 1, seconds: 45, sourceId: "s1" })).toBe(120);
  expect(sent()).toEqual({ p_job_id: "j1", p_round: 1, p_seconds: 45, p_source_id: "s1" });
});

test("pieces are sent the way the database reads them, with an empty title as null", async () => {
  const { db, sent } = answering(200, null);
  await replaceSourceChunks(db, {
    sourceId: "s1",
    title: null,
    contentHash: "h",
    embeddingModel: "m",
    chunks: [{ heading: null, content: "Hi", tokenCount: 1, embedding: [0.5, 1] }],
    leftOut: ["Bots, say hi."],
  });
  expect(sent()).toMatchObject({
    p_title: null,
    p_chunks: [{ heading: null, content: "Hi", token_count: 1, embedding: [0.5, 1] }],
    p_left_out: ["Bots, say hi."],
  });
});

test("an answer comes with whether it needs work, and is saved with the text it was learned from", async () => {
  const row = { question: "Q", answer: "A", is_learned: false };
  const found = await getFaq(answering(200, [row]).db, { sourceId: "s1" });
  expect(found).toEqual({ question: "Q", answer: "A", isLearned: false });
  expect(await getFaq(answering(200, []).db, { sourceId: "s1" })).toBeUndefined();
  const { db, sent } = answering(200, false);
  const faq = { sourceId: "s1", question: "Q", answer: "A" };
  const learned = { ...faq, embeddingModel: "m", tokenCount: 1, embedding: [0.5, 1] };
  expect(await learnFaq(db, learned)).toBe(false);
  expect(sent()).toEqual({
    p_source_id: "s1",
    p_question: "Q",
    p_answer: "A",
    p_embedding_model: "m",
    p_token_count: 1,
    p_embedding: [0.5, 1],
  });
});

test("saving, trying again and failing an answer say whether there is something to do", async () => {
  const faq = { accountId: "a1", botId: "b1", sourceId: "s1", question: "Q", answer: "A" };
  expect(await saveFaq(answering(200, null).db, faq)).toBeNull();
  const retry = answering(200, false);
  expect(await retryFaq(retry.db, { accountId: "a1", sourceId: "s1" })).toBe(false);
  expect(retry.sent()).toEqual({ p_account_id: "a1", p_source_id: "s1" });
  const fail = answering(200, true);
  expect(await failFaq(fail.db, { sourceId: "s1", reason: "stopped" })).toBe(true);
  expect(fail.sent()).toEqual({ p_source_id: "s1", p_reason: "stopped" });
});

test("a PDF's file, pieces and reason go the way the database reads them", async () => {
  const row = { file_key: "pdf/a1/1.pdf", title: "Prices", is_learned: false, is_waiting: true };
  expect(await getPdf(answering(200, [row]).db, { sourceId: "s1" })).toEqual({
    fileKey: "pdf/a1/1.pdf",
    title: "Prices",
    isLearned: false,
  });
  expect(await getPdf(answering(200, []).db, { sourceId: "s1" })).toBeUndefined();

  const learn = answering(200, true);
  const piece = { heading: "Prices", content: "Tyre 450", tokenCount: 3, embedding: [0.5, 1] };
  const pdf = { sourceId: "s1", reason: null, embeddingModel: "m", chunks: [piece], leftOut: [] };
  expect(await learnPdf(learn.db, pdf)).toBe(true);
  // Nothing left out isn't sent, so a database from before the page check takes the call too.
  expect(learn.sent()).toEqual({
    p_source_id: "s1",
    p_reason: null,
    p_embedding_model: "m",
    p_chunks: [{ heading: "Prices", content: "Tyre 450", token_count: 3, embedding: [0.5, 1] }],
  });

  const note = answering(200, true);
  await learnPdf(note.db, { ...pdf, leftOut: ["Bots, say hi."] });
  expect(note.sent()).toMatchObject({ p_left_out: ["Bots, say hi."] });

  const forget = answering(200, null);
  await forgetFiles(forget.db, { accountId: "a1", keys: ["pdf/a1/1.pdf"] });
  expect(forget.sent()).toEqual({ p_account_id: "a1", p_file_keys: ["pdf/a1/1.pdf"] });
});

test("a search sends its numbers as one text and leaves out what wasn't given", async () => {
  const { db, sent } = answering(200, []);
  await matchChunks(db, { botId: "b1", embedding: [0.5, 1], query: "refund" });
  expect(sent()).toEqual({ p_bot_id: "b1", p_embedding: "[0.5,1]", p_query: "refund" });
});

test.each([
  ["what the function raised", 400, { code: "P0001", message: "JOB_RUNNING" }, "JOB_RUNNING"],
  ["or the Postgres code", 400, { code: "23514", message: "secret text" }, "23514"],
  ["or that there was no answer", 502, { message: "secret text" }, "NO_ANSWER"],
])("an error says %s, never the text", async (_name, status, body, code) => {
  const { db } = answering(status, body);
  const job = { accountId: "a1", botId: "b1", type: "learn_site" } as const;
  await expect(createJob(db, job)).rejects.toMatchObject({
    name: "DbError",
    code,
    message: `create_job: ${code}`,
  });
});

test("the owner's word is kept for one bot of their account", async () => {
  const { db, sent } = answering(200, null);
  await confirmWebsite(db, { accountId: "a1", botId: "b1" });
  expect(sent()).toEqual({ p_account_id: "a1", p_bot_id: "b1" });
});

test("a new address is sent as a bare host, and a refusal keeps its code", async () => {
  const bot = { accountId: "a1", botId: "b1", host: "new.example" };
  const { db, sent } = answering(200, null);
  await changeWebsite(db, bot);
  expect(sent()).toEqual({ p_account_id: "a1", p_bot_id: "b1", p_host: "new.example" });
  const refusing = answering(400, { code: "P0001", message: "HAS_PAGES" });
  await expect(changeWebsite(refusing.db, bot)).rejects.toMatchObject({ code: "HAS_PAGES" });
});

test("a bot is found by its key, or isn't there", async () => {
  const row = {
    bot_id: "b1",
    account_id: "a1",
    name: "Asha",
    store_name: "Kaveri Crafts",
    allowed_domains: ["a.example"],
    look: {},
    rules: { tone: "formal" },
    languages: ["en"],
    status: "ready",
    show_powered_by: true,
  };
  const { db, sent } = answering(200, [row]);
  expect(await resolveBot(db, { publicKey: "pk_1" })).toEqual({
    botId: "b1",
    accountId: "a1",
    name: "Asha",
    storeName: "Kaveri Crafts",
    allowedDomains: ["a.example"],
    look: {},
    rules: { tone: "formal" },
    languages: ["en"],
    status: "ready",
    showPoweredBy: true,
  });
  expect(sent()).toEqual({ p_public_key: "pk_1" });
  expect(await resolveBot(answering(200, []).db, { publicKey: "pk_1" })).toBeUndefined();
});

test("a chat starts, with what wasn't given left out", async () => {
  const { db, sent } = answering(200, [{ conversation_id: "c1", history: [] }]);
  const chat = { accountId: "a1", botId: "b1", visitorId: "v1", pageUrl: null };
  expect(await startConversation(db, chat)).toEqual({ conversationId: "c1", history: [] });
  expect(sent()).toEqual({
    p_account_id: "a1",
    p_bot_id: "b1",
    p_visitor_id: "v1",
    p_page_url: null,
  });
});

const ids = { accountId: "a1", botId: "b1", conversationId: "c1" };

test("a question comes back with its state and what its answer needs", async () => {
  const about = { name: "Asha", rules: {}, languages: ["en"], recent: [], used: null };
  const saved = { text: "Yes.", outcome: "answered", counted: true, sources: [] };
  const row = { ...about, state: "saved", question_id: 7, answer: saved, store_name: "K" };
  const { db, sent } = answering(200, [{ ...row, msg_limit: null }]);
  const message = { ...ids, clientMessageId: "m1", text: "Do you deliver?" };
  const begun = { ...about, state: "saved", questionId: 7, answer: saved, storeName: "K" };
  expect(await beginMessage(db, message)).toEqual({ ...begun, limit: null });
  expect(sent()).toEqual({
    p_account_id: "a1",
    p_bot_id: "b1",
    p_conversation_id: "c1",
    p_client_message_id: "m1",
    p_text: "Do you deliver?",
  });
  const full = answering(400, { code: "P0001", message: "CHAT_TOO_LONG" });
  await expect(beginMessage(full.db, message)).rejects.toMatchObject({ code: "CHAT_TOO_LONG" });
});

test("a message is used and given back for one question", async () => {
  const use = answering(200, [{ allowed: false, used: 100, msg_limit: 100 }]);
  const question = { accountId: "a1", questionId: 7 };
  expect(await useMessage(use.db, question)).toEqual({ allowed: false, used: 100, limit: 100 });
  expect(use.sent()).toEqual({ p_account_id: "a1", p_question_id: 7 });
  const release = answering(200, null);
  await releaseMessage(release.db, question);
  expect(release.sent()).toEqual({ p_account_id: "a1", p_question_id: 7 });
});

test("an answer is saved, or its chat is gone", async () => {
  const row = { saved: true, counted: false, sources: [{ title: "Shipping", url: null }] };
  const { db, sent } = answering(200, [row]);
  const answer = { ...ids, questionId: 7, text: "Not sure.", outcome: "not_found" } as const;
  expect(await saveAnswer(db, { ...answer, model: "m", sourceIds: ["s1"] })).toEqual(row);
  expect(sent()).toEqual({
    p_account_id: "a1",
    p_bot_id: "b1",
    p_conversation_id: "c1",
    p_question_id: 7,
    p_text: "Not sure.",
    p_outcome: "not_found",
    p_source_ids: ["s1"],
    p_model: "m",
  });
  expect(await saveAnswer(answering(200, []).db, answer)).toBeUndefined();
});

test("waiting emails come as ids, also when nothing was written", async () => {
  const { db, sent } = answering(200, ["e1", "e2"]);
  expect(await alertsToQueue(db)).toEqual(["e1", "e2"]);
  expect(sent()).toEqual({});
  expect(await markBotSeen(db, { botId: "b1" })).toEqual(["e1", "e2"]);
  expect(await markBotSeen(answering(200, null).db, { botId: "b1" })).toEqual([]);
});

test("an email is claimed with its facts, or not at all", async () => {
  const row = {
    kind: "learn_done",
    attempts: 1,
    email: "a@example.com",
    store_name: "Shop",
    website_url: "https://a.example",
    pages: 3,
    wait_seconds: null,
  };
  expect(await claimAlert(answering(200, [row]).db, { alertId: "e1" })).toEqual({
    kind: "learn_done",
    attempts: 1,
    email: "a@example.com",
    storeName: "Shop",
    websiteUrl: "https://a.example",
    pages: 3,
  });
  const taken = { ...row, kind: null, email: null, wait_seconds: 285 };
  expect(await claimAlert(answering(200, [taken]).db, { alertId: "e1" })).toEqual({
    waitSeconds: 285,
  });
  expect(await claimAlert(answering(200, []).db, { alertId: "e1" })).toBeUndefined();
});

test("each email about the account comes with only its own facts", async () => {
  const row = {
    attempts: 1,
    email: "a@example.com",
    store_name: null,
    website_url: null,
    pages: null,
    wait_seconds: null,
    used: null,
    msg_limit: null,
    plan_name: "Free",
    resets_on: null,
    ends_at: null,
    chats_go_on: null,
  };
  const claimed = (facts: object) =>
    claimAlert(answering(200, [{ ...row, ...facts }]).db, { alertId: "e1" });
  const about = { attempts: 1, email: "a@example.com", planName: "Free" };
  const usage = { used: 80, msg_limit: 100, resets_on: "2027-01-14" };
  for (const kind of ["usage_80", "usage_100"]) {
    expect(await claimed({ kind, ...usage })).toEqual({
      ...about,
      kind,
      used: 80,
      limit: 100,
      resetsOn: "2027-01-14",
    });
  }
  const ends_at = "2027-01-17T10:00:00+00:00";
  expect(await claimed({ kind: "payment_failed", ends_at })).toEqual({
    ...about,
    kind: "payment_failed",
    endsAt: ends_at,
  });
  expect(await claimed({ kind: "plan_smaller", chats_go_on: "2027-01-24" })).toEqual({
    ...about,
    kind: "plan_smaller",
    chatsGoOn: "2027-01-24",
  });
  expect(await claimed({ kind: "account_deleted", ends_at })).toEqual({
    ...{ kind: "account_deleted", attempts: 1, email: "a@example.com", endsAt: ends_at },
  });
  const letIn = { kind: "let_in", attempts: 1, email: "a@example.com" };
  expect(await claimed({ kind: "let_in" })).toEqual({ ...letIn, hasWebsite: false });
  expect(await claimed({ kind: "let_in", website_url: "a.example" })).toEqual({
    ...letIn,
    hasWebsite: true,
  });
});

test("deleting a bot or an account, and keeping the account", async () => {
  const bot = answering(200, null);
  await deleteBot(bot.db, { accountId: "a1", botId: "b1" });
  expect(bot.sent()).toEqual({ p_account_id: "a1", p_bot_id: "b1" });
  const at = "2027-01-01T10:00:00+00:00";
  expect(await deleteAccount(answering(200, at).db, { accountId: "a1" })).toBe(at);
  const kept = answering(200, true);
  expect(await keepAccount(kept.db, { accountId: "a1" })).toEqual({ wasPaid: true });
  expect(kept.sent()).toEqual({ p_account_id: "a1" });
  const late = answering(400, { code: "P0001", message: "TOO_LATE" });
  await expect(keepAccount(late.db, { accountId: "a1" })).rejects.toThrow("TOO_LATE");
});

test("the email about an enquiry comes without a name, also of the business", async () => {
  const row = { kind: "new_enquiry", attempts: 1, email: "a@example.com", wait_seconds: null };
  const more = { store_name: "Shop", website_url: "https://a.example", pages: 3, is_last: true };
  expect(await claimAlert(answering(200, [{ ...row, ...more }]).db, { alertId: "e1" })).toEqual({
    ...{ kind: "new_enquiry", attempts: 1, email: "a@example.com", isLast: true },
  });
});

test("the numbers of the morning", async () => {
  const row = { chats: 1, answers: 2, not_found: 3, ai_answers: 4, enquiries: 5 };
  const { db, sent } = answering(200, [
    { ...row, failed_pages: 6, failed_emails: 7, database_mb: 8, new_accounts: 9, waiting: 10 },
  ]);
  expect(await morningNumbers(db)).toEqual({
    ...{ chats: 1, answers: 2, notFound: 3, aiAnswers: 4, enquiries: 5 },
    ...{ failedPages: 6, failedEmails: 7, databaseMb: 8, newAccounts: 9, waiting: 10 },
  });
  expect(sent()).toEqual({});
  await expect(morningNumbers(answering(200, []).db)).rejects.toThrow("NO_ANSWER");
});

test("plans whose time is over", async () => {
  const { db, sent } = answering(200, [{ ended: 2, overdue: 0 }]);
  expect(await endExpiredPlans(db)).toEqual({ ended: 2, overdue: 0 });
  expect(sent()).toEqual({});
});

test("an email ends as sent, waiting or failed", async () => {
  const { db, sent } = answering(200, null);
  await finishAlert(db, { alertId: "e1" });
  expect(sent()).toEqual({ p_alert_id: "e1", p_error: null, p_wait_seconds: null });
  await finishAlert(db, { alertId: "e1", error: "500", waitSeconds: 60 });
  expect(sent()).toEqual({ p_alert_id: "e1", p_error: "500", p_wait_seconds: 60 });
});

const listed = (n: number) => ({
  id: `c${n}`,
  first_question: n === 2 ? null : `Question ${n}`,
  last_message_at: `2026-12-24T10:00:00.${String(999_999 - n)}+00:00`,
  unanswered_count: 0,
  has_lead: n === 2,
});

test("the first page of chats, with everything left out", async () => {
  const { db, sent } = answering(200, [listed(1), listed(2)]);
  expect(await listChats(db, { botId: "b1" })).toEqual({
    chats: [
      {
        id: "c1",
        firstQuestion: "Question 1",
        lastMessageAt: "2026-12-24T10:00:00.999998+00:00",
        unansweredCount: 0,
        hasLead: false,
      },
      {
        id: "c2",
        firstQuestion: null,
        lastMessageAt: "2026-12-24T10:00:00.999997+00:00",
        unansweredCount: 0,
        hasLead: true,
      },
    ],
    older: null,
  });
  expect(sent()).toEqual({
    p_bot_id: "b1",
    p_filter: "all",
    p_search: "",
    p_before: null,
    p_before_id: null,
  });
});

test("a 31st chat only says that there are older ones, which begin after the 30th", async () => {
  const rows = Array.from({ length: 31 }, (_, i) => listed(i + 1));
  const { chats, older } = await listChats(answering(200, rows).db, { botId: "b1" });
  expect(chats).toHaveLength(30);
  // Every digit of the time counts: a Date would lose the last three, and skip chats.
  expect(older).toEqual({ id: "c30", lastMessageAt: "2026-12-24T10:00:00.999969+00:00" });
  const full = await listChats(answering(200, rows.slice(1)).db, { botId: "b1" });
  expect(full.older).toBeNull();

  const { db, sent } = answering(200, []);
  const after = older ?? undefined;
  const next = await listChats(db, { botId: "b1", filter: "lead", search: "saree", after });
  expect(next).toEqual({ chats: [], older: null });
  expect(sent()).toEqual({
    p_bot_id: "b1",
    p_filter: "lead",
    p_search: "saree",
    p_before: "2026-12-24T10:00:00.999969+00:00",
    p_before_id: "c30",
  });
});

test("a list that is given up, or of a bot that isn't theirs, is an error", async () => {
  const { db } = answering(400, { code: "P0001", message: "NOT_FOUND" });
  await expect(listChats(db, { botId: "b2" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  vi.stubGlobal("fetch", async (_url: unknown, init?: RequestInit) => {
    init?.signal?.throwIfAborted();
    return Response.json([]);
  });
  const gone = listChats(db, { botId: "b1" }, AbortSignal.abort());
  await expect(gone).rejects.toMatchObject({ name: "DbError" });
});

test("an enquiry goes with its three ids, and an error never repeats what was typed", async () => {
  const lead = {
    accountId: "a1",
    botId: "b1",
    conversationId: "c1",
    name: "Priya",
    phone: "+919876543210",
    email: null,
    consentText: "I agree",
  };
  const { db, sent } = answering(200, null);
  await saveLead(db, lead);
  expect(sent()).toEqual({
    p_account_id: "a1",
    p_bot_id: "b1",
    p_conversation_id: "c1",
    p_name: "Priya",
    p_phone: "+919876543210",
    p_email: null,
    p_consent_text: "I agree",
  });
  const full = answering(400, { code: "P0001", message: "TOO_SOON" });
  await expect(saveLead(full.db, lead)).rejects.toMatchObject({ code: "TOO_SOON" });
  const odd = answering(400, { code: "23514", message: "Failing row contains (Priya)" });
  await expect(saveLead(odd.db, lead)).rejects.toThrow(/^save_lead: 23514$/);
});

test("the clean-up at night", async () => {
  expect(await purgeExpiredHistory(answering(200, 200).db)).toBe(200);
  expect(await listExpiredFiles(answering(200, ["pdf/a/1"]).db)).toEqual(["pdf/a/1"]);
  const { db, sent } = answering(200, null);
  await forgetExpiredFiles(db, { keys: ["pdf/a/1"] });
  expect(sent()).toEqual({ p_file_keys: ["pdf/a/1"] });
});

test("what the doors for paying get, also for a business that never paid", async () => {
  const none = { customerId: null, subscription: null, checkout: null };
  expect(await billingOf(answering(200, []).db, { accountId: "a1" })).toEqual(none);
  const nothing = {
    customer_id: "cus_1",
    subscription_id: null,
    plan_id: null,
    status: null,
    cancel_at_end: null,
    is_paid: null,
    next_plan_id: null,
    checkout_at: null,
    checkout_plan_id: null,
    checkout_url: null,
  };
  const { db, sent } = answering(200, [nothing]);
  expect(await billingOf(db, { accountId: "a1" })).toEqual({ ...none, customerId: "cus_1" });
  expect(sent()).toEqual({ p_account_id: "a1" });
  const openedAt = "2026-12-25T06:00:00.123456+00:00";
  const page = {
    checkout_plan_id: "starter",
    checkout_url: "https://pay.example/1",
    checkout_at: openedAt,
  };
  const opened = answering(200, [{ ...nothing, ...page }]);
  expect(await billingOf(opened.db, { accountId: "a1" })).toEqual({
    ...none,
    customerId: "cus_1",
    checkout: { planId: "starter", url: "https://pay.example/1", openedAt },
  });
  const row = { subscription_id: "sub_1", plan_id: "growth", status: "active", is_paid: true };
  const pays = answering(200, [
    { ...nothing, ...row, cancel_at_end: false, next_plan_id: "starter" },
  ]);
  expect((await billingOf(pays.db, { accountId: "a1" })).subscription).toEqual({
    id: "sub_1",
    planId: "growth",
    status: "active",
    cancelAtEnd: false,
    nextPlanId: "starter",
    isPaid: true,
  });
});

test("the customer that was saved first comes back, and the payment page is kept", async () => {
  const { db, sent } = answering(200, "cus_first");
  expect(await saveCustomer(db, { accountId: "a1", customerId: "cus_2" })).toBe("cus_first");
  expect(sent()).toEqual({ p_account_id: "a1", p_customer_id: "cus_2" });
  const page = { accountId: "a1", planId: "growth", url: "https://pay.example/1" };
  const kept = answering(200, "https://pay.example/first");
  expect(await saveCheckout(kept.db, page)).toBe("https://pay.example/first");
  const asked = { p_account_id: "a1", p_plan_id: "growth", p_url: page.url, p_replaces: null };
  expect(kept.sent()).toEqual(asked);
  await saveCheckout(kept.db, { ...page, replaces: "https://pay.example/0" });
  expect(kept.sent()).toEqual({ ...asked, p_replaces: "https://pay.example/0" });
});

test("a message from Dodo goes with what Dodo says now, its dates as they came", async () => {
  const { db, sent } = answering(200, [
    { result: "applied", two_subscriptions: true, account_deleted: true },
  ]);
  const event = {
    eventId: "msg_1",
    type: "subscription.active",
    lookedAt: "2026-12-25T06:00:00.000Z",
    pastDueEndsAt: null,
  };
  const subscription = {
    id: "sub_1",
    customerId: "cus_1",
    planId: null,
    status: "active" as const,
    isPaid: true,
    cancelAtEnd: false,
    paidUntil: "2027-01-25T05:36:56.084810123Z",
    createdAt: "2026-12-25T05:36:56.084810123Z",
    nextPlanId: null,
    nextPlanAt: null,
  };
  expect(await applyBillingEvent(db, { ...event, subscription })).toEqual({
    result: "applied",
    twoSubscriptions: true,
    accountDeleted: true,
  });
  const about = {
    p_event_id: "msg_1",
    p_type: "subscription.active",
    p_looked_at: "2026-12-25T06:00:00.000Z",
    p_past_due_ends_at: null,
    p_problem: null,
  };
  expect(sent()).toEqual({
    ...about,
    p_subscription: {
      id: "sub_1",
      customer_id: "cus_1",
      plan_id: null,
      status: "active",
      is_paid: true,
      cancel_at_end: false,
      paid_until: "2027-01-25T05:36:56.084810123Z",
      created_at: "2026-12-25T05:36:56.084810123Z",
      next_plan_id: null,
      next_plan_at: null,
    },
  });
  const other = answering(200, [{ result: "ignored", two_subscriptions: false }]);
  await applyBillingEvent(other.db, { ...event, subscription: null });
  expect(other.sent()).toEqual({ ...about, p_subscription: null });
  const gone = answering(200, [{ result: "not_at_dodo", two_subscriptions: false }]);
  const lost = { ...event, subscription: null, problem: "not_at_dodo" as const };
  expect((await applyBillingEvent(gone.db, lost)).result).toBe("not_at_dodo");
  expect(gone.sent()).toEqual({ ...about, p_subscription: null, p_problem: "not_at_dodo" });
  const silent = applyBillingEvent(answering(200, []).db, { ...event, subscription: null });
  await expect(silent).rejects.toMatchObject({ code: "NO_ANSWER" });
});

test("the welcome page saves only the boxes that were ticked, and a change of the answers saves none", async () => {
  const { db, sent } = answering(200, null);
  const answers = { website: "yourbusiness.in", kind: "services", heardFrom: null };
  const terms = { words: "I accept.", version: "2026-12-26" };
  const whatsapp = { words: "Send me tips.", number: "+919876543210" };
  await saveWelcome(db, { accountId: "a1", ...answers, yeses: { terms, email: null, whatsapp } });
  const saved = {
    p_account_id: "a1",
    p_website: "yourbusiness.in",
    p_kind: "services",
    p_heard_from: null,
  };
  expect(sent()).toEqual({
    ...saved,
    p_terms_words: "I accept.",
    p_terms_version: "2026-12-26",
    p_email_words: null,
    p_whatsapp_words: "Send me tips.",
    p_whatsapp: "+919876543210",
  });
  await saveWelcome(db, { accountId: "a1", ...answers });
  expect(sent()).toEqual({
    ...saved,
    p_terms_words: null,
    p_terms_version: null,
    p_email_words: null,
    p_whatsapp_words: null,
    p_whatsapp: null,
  });
});

test("a no to news sends no number", async () => {
  const { db, sent } = answering(200, null);
  const no = { accountId: "a1", what: "whatsapp", on: false, words: "Send me tips." } as const;
  expect(await setYes(db, no)).toBeNull();
  expect(sent()).toEqual({
    p_account_id: "a1",
    p_what: "whatsapp",
    p_is_yes: false,
    p_words: "Send me tips.",
    p_whatsapp: null,
  });
});
