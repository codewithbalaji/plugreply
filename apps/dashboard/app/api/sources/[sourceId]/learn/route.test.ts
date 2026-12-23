// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { answers, step } from "../../../../../test/fake-db";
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

const sourceId = "0b0a3d0e-7a51-4b0e-9d4e-222222222222";
const retry = (id = sourceId, origin = "https://app.test") =>
  POST(
    new Request(`https://app.test/api/sources/${id}/learn`, {
      method: "POST",
      headers: { Origin: origin },
    }),
    { params: Promise.resolve({ sourceId: id }) },
  );

beforeEach(() => {
  startServer();
  Object.assign(functions, { retry_faq: true, fail_faq: true, retry_pdf: true, fail_pdf: true });
  answers.sources = () => ({ data: { type: "faq" } });
  answers.accounts = () => ({ data: { id: "account-a" } });
});

test("an answer is learned again for its owner, with the text the database has", async () => {
  expect((await retry()).status).toBe(200);
  expect(called()).toEqual([["retry_faq", { p_account_id: "account-a", p_source_id: sourceId }]]);
  expect(queueSend.mock.calls).toEqual([[{ type: "faq", sourceId }]]);
});

test("a PDF is learned once its file has arrived, or again", async () => {
  answers.sources = (query) => {
    expect(step(query, "eq")).toEqual(["id", sourceId]);
    return { data: { type: "pdf" } };
  };
  expect((await retry()).status).toBe(200);
  expect(called()).toEqual([["retry_pdf", { p_account_id: "account-a", p_source_id: sourceId }]]);
  expect(queueSend.mock.calls).toEqual([[{ type: "pdf", sourceId }]]);

  functions.retry_pdf = false; // learned already
  await retry();
  expect(queueSend).toHaveBeenCalledOnce();
});

test("when the queue refuses a PDF, it says so", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  answers.sources = () => ({ data: { type: "pdf" } });
  queueSend.mockRejectedValue(new Error("full"));
  expect((await retry()).status).toBe(200);
  expect(called()[1]).toEqual(["fail_pdf", { p_source_id: sourceId, p_reason: "stopped" }]);
});

test("when the database fails nothing is sent", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  answers.sources = () => ({ error: { code: "57014" } });
  expect((await retry()).status).toBe(500);
  expect(called()).toEqual([]);
});

test("one that is learned already isn't sent again", async () => {
  functions.retry_faq = false;
  expect((await retry()).status).toBe(200);
  expect(queueSend).not.toHaveBeenCalled();
});

test("when the queue refuses, the answer says so again", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  queueSend.mockRejectedValue(new Error("full"));
  expect((await retry()).status).toBe(200);
  expect(called()[1]).toEqual(["fail_faq", { p_source_id: sourceId, p_reason: "stopped" }]);
});

test("somebody else's answer, or no answer at all, isn't found", async () => {
  answers.sources = () => ({ data: null });
  functions.retry_faq = new Error("NOT_FOUND");
  expect(await problem(await retry())).toMatchObject([404, { code: "NOT_FOUND" }]);
  expect(await problem(await retry("1 or 1=1"))).toMatchObject([404, { code: "NOT_FOUND" }]);
  expect(called()).toHaveLength(1);
  expect(queueSend).not.toHaveBeenCalled();
});

test("signed-out visitors and other websites are refused", async () => {
  expect((await retry(sourceId, "https://evil.test")).status).toBe(403);
  getUser.mockResolvedValue({ data: { user: null } });
  expect((await retry()).status).toBe(401);
  expect(called()).toEqual([]);
});
