// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { answers, type Query } from "../../../../../test/fake-db";
import {
  called,
  functions,
  getUser,
  problem,
  queueSend,
  startServer,
} from "../../../../../test/fake-server";
import { POST } from "./route";

vi.mock("next/headers", async () => (await import("../../../../../test/fake-server")).nextHeaders);
vi.mock("@supabase/ssr", async () => (await import("../../../../../test/fake-server")).ssr);
vi.mock(
  "@opennextjs/cloudflare",
  async () => (await import("../../../../../test/fake-server")).cloudflare,
);

const botId = "0b0a3d0e-7a51-4b0e-9d4e-111111111111";
const sourceId = "0b0a3d0e-7a51-4b0e-9d4e-222222222222";
const typed = { sourceId, question: "Do you deliver on Sundays?", answer: "Yes, before noon." };
const save = (body: unknown = typed, { id = botId, origin = "https://app.test" } = {}) =>
  POST(
    new Request(`https://app.test/api/bots/${id}/faqs`, {
      method: "POST",
      headers: { Origin: origin },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ botId: id }) },
  );
const bots = vi.fn<(query: Query) => { data?: unknown; error?: unknown }>();

beforeEach(() => {
  startServer();
  Object.assign(functions, { save_faq: sourceId, fail_faq: true });
  answers.bots = bots
    .mockReset()
    .mockReturnValue({ data: { id: botId, account_id: "account-a", status: "ready" } });
});

test("a new answer is saved for the owner's own bot, and sent to be learned", async () => {
  const response = await save({
    sourceId,
    question: "  Do you deliver on Sundays? ",
    answer: "Yes.\nTill 8. ",
  });
  expect(response.status).toBe(200);
  expect(bots.mock.calls[0]?.[0].steps).toContainEqual(["eq", "id", botId]);
  expect(called()).toEqual([
    [
      "save_faq",
      {
        p_account_id: "account-a",
        p_bot_id: botId,
        p_source_id: sourceId,
        p_question: "Do you deliver on Sundays?",
        p_answer: "Yes.\nTill 8.",
      },
    ],
  ]);
  expect(queueSend.mock.calls).toEqual([[{ type: "faq", sourceId }]]);
});

test("an answer that is learned already isn't sent again", async () => {
  functions.save_faq = null;
  expect((await save()).status).toBe(200);
  expect(queueSend).not.toHaveBeenCalled();
});

test("the id of something else isn't found", async () => {
  functions.save_faq = new Error("NOT_FOUND");
  expect(await problem(await save())).toMatchObject([404, { code: "NOT_FOUND" }]);
  expect(queueSend).not.toHaveBeenCalled();
});

test("another owner's bot isn't found, and the secret key is never used", async () => {
  bots.mockReturnValue({ data: null }); // row-level security hides it
  expect((await save()).status).toBe(404);
  expect((await save(typed, { id: "1 or 1=1" })).status).toBe(404);
  expect(called()).toEqual([]);
});

test("signed-out visitors and other websites are refused", async () => {
  expect((await save(typed, { origin: "https://evil.test" })).status).toBe(403);
  getUser.mockResolvedValue({ data: { user: null } });
  expect((await save()).status).toBe(401);
  expect(called()).toEqual([]);
});

test("a full plan is said in plain words", async () => {
  functions.save_faq = new Error("LIMIT_REACHED");
  const [status, error] = await problem(await save());
  expect([status, error.code]).toEqual([409, "LIMIT_REACHED"]);
  expect(error.message).toMatch(/plan is full/);
  expect(queueSend).not.toHaveBeenCalled();
});

test("after very many saves in a day the owner is asked to go on later", async () => {
  functions.save_faq = new Error("TOO_SOON");
  expect(await problem(await save())).toEqual([
    429,
    {
      code: "TOO_SOON",
      message: "You've saved many answers in the last 24 hours. Please try again later.",
    },
  ]);
  expect(queueSend).not.toHaveBeenCalled();
});

test("when the queue refuses, the answer is kept and marked, and the log has no words of the owner", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  queueSend.mockRejectedValue(new TypeError("Do you deliver on Sundays?"));
  expect((await save()).status).toBe(200);
  expect(called()[1]).toEqual(["fail_faq", { p_source_id: sourceId, p_reason: "stopped" }]);
  expect(log.mock.calls.join()).toContain(sourceId);
  expect(log.mock.calls.join()).not.toMatch(/Sunday|noon/);
});

const letters = (n: number) => "a".repeat(n);
test("the longest question and answer fit", async () => {
  expect((await save({ sourceId, question: letters(300), answer: letters(2000) })).status).toBe(
    200,
  );
});
test.each([
  ["a question that is too long", { ...typed, question: letters(301) }, /300 letters/],
  ["an answer that is too long", { ...typed, answer: letters(2001) }, /2,000 letters/],
  ["an empty question", { ...typed, question: "  " }, /Type a question/],
  ["an empty answer", { ...typed, answer: "" }, /Type an answer/],
  ["no id", { ...typed, sourceId: undefined }, /./],
  ["an odd id", { ...typed, sourceId: "1 or 1=1" }, /./],
  ["an account", { ...typed, account_id: "account-b" }, /./],
  ["a bot", { ...typed, botId: "bot-b" }, /./],
  ["nothing", null, /./],
])("%s in the body is refused", async (_, body, words) => {
  const [status, error] = await problem(await save(body));
  expect(status).toBe(400);
  expect(error.message).toMatch(words);
  expect(called()).toEqual([]);
});
