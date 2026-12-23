// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { answers } from "../../../../test/fake-db";
import {
  called,
  functions,
  getUser,
  problem,
  startServer,
  storage,
} from "../../../../test/fake-server";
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
    ["files_to_remove", { p_account_id: "account-a" }],
  ]);
});

const file = "pdf/account-a/1.pdf";
const removed = ["delete_source", { p_account_id: "account-a", p_source_id: sourceId }];

const files = ["pdf/account-a/old.pdf", file];

test("a PDF's file is deleted too, and older ones once more", async () => {
  functions.delete_source = file;
  functions.files_to_remove = files;
  expect(await (await remove()).json()).toEqual({ fileLeft: false });
  expect(called()).toEqual([
    removed,
    ["files_to_remove", { p_account_id: "account-a" }],
    ["DELETE private-files", { prefixes: files }],
    ["forget_files", { p_account_id: "account-a", p_file_keys: files }],
  ]);
});

test("a learned PDF has no file, but one that was left over is tried again", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  functions.delete_source = null;
  functions.files_to_remove = [file];
  expect(await (await remove()).json()).toEqual({ fileLeft: false });
  expect(called()).toContainEqual(["DELETE private-files", { prefixes: [file] }]);
  storage.broken = 2;
  expect(await (await remove()).json()).toEqual({ fileLeft: true });
});

test("deleting the file is tried a second time at once", async () => {
  functions.delete_source = file;
  functions.files_to_remove = files;
  storage.broken = 1;
  expect(await (await remove()).json()).toEqual({ fileLeft: false });
  expect(called().filter(([name]) => name === "DELETE private-files")).toHaveLength(2);
});

test("when the file can't be deleted we say so, and its name is kept for later", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  functions.delete_source = file;
  functions.files_to_remove = files;
  storage.broken = 2;
  expect(await (await remove()).json()).toEqual({ fileLeft: true });
  expect(called().map(([name]) => name)).not.toContain("forget_files");
  expect(log.mock.calls.join()).toContain("files_not_removed");
  expect(log.mock.calls.join()).not.toContain("account-a");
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
