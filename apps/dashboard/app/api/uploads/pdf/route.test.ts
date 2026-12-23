// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { answers, step } from "../../../../test/fake-db";
import {
  called,
  functions,
  getUser,
  problem,
  queueSend,
  secretKey,
  startServer,
  storage,
} from "../../../../test/fake-server";
import { POST } from "./route";

vi.mock("next/headers", async () => (await import("../../../../test/fake-server")).nextHeaders);
vi.mock("@supabase/ssr", async () => (await import("../../../../test/fake-server")).ssr);
vi.mock(
  "@opennextjs/cloudflare",
  async () => (await import("../../../../test/fake-server")).cloudflare,
);

const botId = "0b0a3d0e-7a51-4b0e-9d4e-111111111111";
const sourceId = "0b0a3d0e-7a51-4b0e-9d4e-222222222222";
const file = { sourceId, botId, name: "Price list.pdf", size: 5000 };
const start = (body: object = file, origin = "https://app.test") =>
  POST(
    new Request("https://app.test/api/uploads/pdf", {
      method: "POST",
      headers: { Origin: origin },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  startServer();
  functions.add_pdf = "pdf/account-a/1.pdf";
  answers.bots = (query) => {
    expect(step(query, "eq")).toEqual(["id", botId]);
    return { data: { id: botId, account_id: "account-a", status: "ready" } };
  };
});

test("the PDF gets its place, and an address for one file in the owner's own folder", async () => {
  const response = await start();
  expect(response.status).toBe(200);
  const [[name, row], , [upload]] = called() as [
    [string, { p_file_key: string }],
    unknown,
    [string],
  ];
  expect(name).toBe("add_pdf");
  expect(row).toEqual({
    p_account_id: "account-a",
    p_bot_id: botId,
    p_source_id: sourceId,
    p_title: "Price list",
    p_file_key: expect.stringMatching(/^pdf\/account-a\/[0-9a-f-]{36}\.pdf$/),
    p_file_size: 5000,
  });
  // The key the database gives: an earlier one, when this PDF was started before.
  expect(upload).toBe("POST upload/sign/private-files/pdf/account-a/1.pdf");
  expect(await response.json()).toEqual({
    uploadUrl: expect.stringContaining("/upload/sign/private-files/pdf/account-a/1.pdf?token=t"),
  });
  // The bot reads it when the file has arrived, not before.
  expect(queueSend).not.toHaveBeenCalled();
});

test("a file's name becomes a title the database can keep", async () => {
  for (const [name, title] of [
    ["விலை பட்டியல்.PDF", "விலை பட்டியல்"],
    [".pdf", "PDF"],
    [`${"😀".repeat(300)}.pdf`, "😀".repeat(200)],
    ["a\u0000b\ud83d.pdf", "a b"],
    ["\u202eMe\u061cnu\u2066.pdf\u200f", "Menu"], // these turn round the words next to them
    ["க்\u200dஷ.pdf", "க்\u200dஷ"], // this one belongs to the word
  ]) {
    await start({ ...file, name });
    const added = called().filter(([called]) => called === "add_pdf");
    expect(added.at(-1)?.[1].p_title).toBe(title);
  }
});

test("the size, the bot and every other field are checked before anything is made", async () => {
  expect(await problem(await start({ ...file, size: 10 * 1024 * 1024 + 1 }))).toMatchObject([
    400,
    { message: "This PDF is too big. Choose one of 10 MB or less." },
  ]);
  expect((await start({ ...file, size: 0 })).status).toBe(400);
  expect((await start({ ...file, botId: "bot-1" })).status).toBe(400);
  expect((await start({ ...file, sourceId: "1" })).status).toBe(400);
  expect((await start({ ...file, accountId: "account-b" })).status).toBe(400);
  expect((await start({ ...file, fileKey: "pdf/account-b/1.pdf" })).status).toBe(400);
  answers.bots = () => ({ data: null });
  expect(await problem(await start())).toMatchObject([404, { code: "NOT_FOUND" }]);
  expect(called()).toEqual([]);
});

test("a full plan is said in plain words, and no address is given", async () => {
  functions.add_pdf = new Error("LIMIT_REACHED");
  expect(await problem(await start())).toEqual([
    409,
    { code: "LIMIT_REACHED", message: "Your plan is full. Remove a PDF to add a new one." },
  ]);
  expect(called()).toHaveLength(1);
});

test("an account that starts very many PDFs in a day has to wait", async () => {
  functions.add_pdf = new Error("TOO_SOON");
  expect(await problem(await start())).toEqual([
    429,
    {
      code: "TOO_SOON",
      message:
        "You've uploaded or tried again many times in the last 24 hours. Please try again later.",
    },
  ]);
  expect(called()).toHaveLength(1);
});

test("without an address the PDF gives its place back, and the log has no name and no key", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  storage.broken = 9;
  expect(await problem(await start())).toMatchObject([500, { code: "INTERNAL" }]);
  expect(called().at(-1)).toEqual([
    "delete_source",
    { p_account_id: "account-a", p_source_id: sourceId },
  ]);
  const logged = log.mock.calls.join();
  expect(logged).toContain("FileError");
  expect(logged).not.toMatch(new RegExp(`Price|account-a|${secretKey}`));
});

test("signed-out visitors and other websites are refused", async () => {
  expect((await start(file, "https://evil.test")).status).toBe(403);
  getUser.mockResolvedValue({ data: { user: null } });
  expect((await start()).status).toBe(401);
  expect(called()).toEqual([]);
});
