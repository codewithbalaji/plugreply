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

  functions.retry_pdf = false; // learned already, or its message is still on the way
  await retry();
  expect(queueSend).toHaveBeenCalledOnce();
});

test("an answer can't be tried again without end", async () => {
  functions.retry_faq = new Error("TOO_SOON");
  expect(await problem(await retry())).toEqual([
    429,
    {
      code: "TOO_SOON",
      message: "You've saved many answers in the last 24 hours. Please try again later.",
    },
  ]);
  expect(queueSend).not.toHaveBeenCalled();
});

test("a PDF can't be tried again without end", async () => {
  answers.sources = () => ({ data: { type: "pdf" } });
  functions.retry_pdf = new Error("TOO_SOON");
  expect(await problem(await retry())).toEqual([
    429,
    {
      code: "TOO_SOON",
      message:
        "You've uploaded or tried again many times in the last 24 hours. Please try again later.",
    },
  ]);
  expect(queueSend).not.toHaveBeenCalled();
});

test("a PDF that was removed while it was sent leaves no file", async () => {
  answers.sources = () => ({ data: null });
  functions.files_to_remove = ["pdf/account-a/1.pdf"];
  expect(await problem(await retry())).toMatchObject([404, { code: "NOT_FOUND" }]);
  expect(called().map(([name]) => name)).toEqual([
    "files_to_remove",
    "DELETE private-files",
    "forget_files",
  ]);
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
  functions.retry_faq = new Error("NOT_FOUND");
  expect(await problem(await retry())).toMatchObject([404, { code: "NOT_FOUND" }]);
  answers.sources = () => ({ data: null });
  expect(await problem(await retry())).toMatchObject([404, { code: "NOT_FOUND" }]);
  expect(await problem(await retry("1 or 1=1"))).toMatchObject([404, { code: "NOT_FOUND" }]);
  expect(called().map(([name]) => name)).toEqual(["retry_faq", "files_to_remove"]);
  expect(queueSend).not.toHaveBeenCalled();
});

test("signed-out visitors and other websites are refused", async () => {
  expect((await retry(sourceId, "https://evil.test")).status).toBe(403);
  getUser.mockResolvedValue({ data: { user: null } });
  expect((await retry()).status).toBe(401);
  expect(called()).toEqual([]);
});
