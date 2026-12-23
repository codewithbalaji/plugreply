import { expect, test, vi } from "vitest";
import { serverClient } from "./client";
import {
  addSources,
  changeWebsite,
  confirmWebsite,
  createJob,
  failFaq,
  forgetFiles,
  getFaq,
  getPdf,
  getRound,
  getSource,
  learnFaq,
  learnPdf,
  matchChunks,
  pauseJob,
  replaceSourceChunks,
  retryFaq,
  saveFaq,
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
  });
  expect(sent()).toMatchObject({
    p_title: null,
    p_chunks: [{ heading: null, content: "Hi", token_count: 1, embedding: [0.5, 1] }],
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
    isWaiting: true,
  });
  expect(await getPdf(answering(200, []).db, { sourceId: "s1" })).toBeUndefined();

  const learn = answering(200, true);
  const piece = { heading: "Prices", content: "Tyre 450", tokenCount: 3, embedding: [0.5, 1] };
  const pdf = { sourceId: "s1", reason: null, embeddingModel: "m", chunks: [piece] };
  expect(await learnPdf(learn.db, pdf)).toBe(true);
  expect(learn.sent()).toEqual({
    p_source_id: "s1",
    p_reason: null,
    p_embedding_model: "m",
    p_chunks: [{ heading: "Prices", content: "Tyre 450", token_count: 3, embedding: [0.5, 1] }],
  });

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
