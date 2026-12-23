// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { answers } from "../../../../test/fake-db";
import { called, functions, getUser, problem, startServer } from "../../../../test/fake-server";
import { DELETE } from "./route";

vi.mock("next/headers", async () => (await import("../../../../test/fake-server")).nextHeaders);
vi.mock("@supabase/ssr", async () => (await import("../../../../test/fake-server")).ssr);
vi.mock(
  "@opennextjs/cloudflare",
  async () => (await import("../../../../test/fake-server")).cloudflare,
);

const sourceId = "0b0a3d0e-7a51-4b0e-9d4e-222222222222";
const remove = (id = sourceId, origin = "https://app.test") =>
  DELETE(
    new Request(`https://app.test/api/sources/${id}`, {
      method: "DELETE",
      headers: { Origin: origin },
    }),
    { params: Promise.resolve({ sourceId: id }) },
  );

beforeEach(() => {
  startServer();
  answers.accounts = () => ({ data: { id: "account-a" } });
});

test("a page is removed with the signed-in owner's own account", async () => {
  expect((await remove()).status).toBe(200);
  expect(called()).toEqual([
    ["delete_source", { p_account_id: "account-a", p_source_id: sourceId }],
  ]);
});

test("somebody else's page, or no page at all, isn't found", async () => {
  functions.delete_source = new Error("NOT_FOUND");
  expect(await problem(await remove())).toMatchObject([404, { code: "NOT_FOUND" }]);
  expect(await problem(await remove("page-1"))).toMatchObject([404, { code: "NOT_FOUND" }]);
  expect(called()).toHaveLength(1);
});

test("when the database fails nothing is removed", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  answers.accounts = () => ({ error: { code: "57014" } });
  expect(await problem(await remove())).toMatchObject([500, { code: "INTERNAL" }]);
  expect(called()).toEqual([]);
  expect(log.mock.calls.join()).toContain("57014");
});

test("signed-out visitors and other websites are refused", async () => {
  expect((await remove(sourceId, "https://evil.test")).status).toBe(403);
  getUser.mockResolvedValue({ data: { user: null } });
  expect((await remove()).status).toBe(401);
  expect(called()).toEqual([]);
});
