import { serverClient } from "@plugreply/db/client";
import { createFiles, newPdfKey } from "@plugreply/shared/files";
import { afterEach, expect, test, vi } from "vitest";

// With the real Supabase client, so a change in its answers shows here.
const key = "pdf/account-a/1.pdf";
function answering(answer: () => Response) {
  const fetch = vi.fn(async (_url: unknown, _init?: RequestInit) => answer());
  vi.stubGlobal("fetch", fetch);
  const calls = () => fetch.mock.calls.map(([url, init]) => [init?.method, String(url)]);
  return { files: createFiles(serverClient("https://db.example", "sb_secret_test")), fetch, calls };
}
afterEach(() => vi.unstubAllGlobals());

test("an upload address is for one file in the private bucket, and never replaces one", async () => {
  const path = `/object/upload/sign/private-files/${key}?token=t`;
  const { files, fetch, calls } = answering(() => Response.json({ url: path }));
  expect(await files.uploadAddress(key)).toBe(`https://db.example/storage/v1${path}`);
  expect(calls()).toEqual([
    ["POST", `https://db.example/storage/v1/object/upload/sign/private-files/${key}`],
  ]);
  expect(new Headers(fetch.mock.calls[0]?.[1]?.headers).get("x-upsert")).toBeNull();
});

test("a file is opened with its bytes, and one that isn't there is nothing", async () => {
  const there = answering(() => new Response("%PDF-1.7"));
  expect(new TextDecoder().decode(await there.files.open(key))).toBe("%PDF-1.7");

  for (const [status, body] of [
    [404, { statusCode: "404", error: "not_found", message: "Object not found" }],
    [400, { statusCode: "404", error: "not_found", message: "Object not found" }],
    [400, { code: "NoSuchKey", message: "Object not found" }],
  ] as const) {
    const { files } = answering(() => Response.json(body, { status }));
    expect(await files.open(key)).toBeUndefined();
  }
});

test("any other answer is an error, without the file's name", async () => {
  const { files } = answering(() =>
    Response.json({ statusCode: "500", message: `${key} broke` }, { status: 500 }),
  );
  for (const action of [files.open(key), files.uploadAddress(key), files.remove([key])]) {
    const error = await action.catch((thrown) => thrown);
    expect(error).toMatchObject({ name: "FileError", code: "500" });
    expect(String(error)).not.toContain("account-a");
  }
});

test("files are removed by name", async () => {
  const { files, fetch, calls } = answering(() => Response.json([]));
  await files.remove([key]);
  expect(calls()).toEqual([["DELETE", "https://db.example/storage/v1/object/private-files"]]);
  expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))).toEqual({ prefixes: [key] });
});

test("every PDF gets a new name in its owner's folder", () => {
  expect(newPdfKey("account-a")).toMatch(/^pdf\/account-a\/[0-9a-f-]{36}\.pdf$/);
  expect(newPdfKey("account-a")).not.toBe(newPdfKey("account-a"));
});
