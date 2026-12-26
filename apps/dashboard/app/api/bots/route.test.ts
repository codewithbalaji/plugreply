// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import {
  called,
  functions,
  getUser,
  problem,
  queueSend,
  secretKey,
  startServer,
} from "../../../test/fake-server";
import { POST } from "./route";

const insert = vi.fn();
vi.mock("next/headers", async () => (await import("../../../test/fake-server")).nextHeaders);
vi.mock(
  "@opennextjs/cloudflare",
  async () => (await import("../../../test/fake-server")).cloudflare,
);
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: { getUser },
    from: (table: string) =>
      table === "accounts"
        ? { select: () => ({ single: async () => ({ data: { id: "account-a" }, error: null }) }) }
        : { insert: (row: unknown) => ({ select: () => ({ single: async () => insert(row) }) }) },
  }),
}));

const post = (body: unknown, origin = "https://app.test") =>
  POST(
    new Request("https://app.test/api/bots", {
      method: "POST",
      headers: { Origin: origin },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

beforeEach(() => {
  startServer();
  insert.mockReset().mockReturnValue({ data: { id: "bot-1", public_key: "pk_1" }, error: null });
});

test("a website makes a bot in the owner's own account", async () => {
  const response = await post({ website: "http://WWW.PriyaSarees.in/shop", mayUse: true });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ botId: "bot-1", publicKey: "pk_1", jobId: "job-1" });
  expect(response.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
  expect(insert).toHaveBeenCalledWith({
    account_id: "account-a",
    name: "priyasarees.in Help",
    store_name: "priyasarees.in",
    website_url: "https://www.priyasarees.in",
    allowed_domains: ["www.priyasarees.in"],
  });
});

test("long addresses are cut to fit the bot's name", async () => {
  await post({ website: `${"a".repeat(60)}.${"b".repeat(60)}.in`, mayUse: true });
  const { name, store_name } = insert.mock.lastCall?.[0] ?? {};
  expect([name.length, store_name.length]).toEqual([40, 60]);
  expect(name.endsWith(" Help")).toBe(true);
});

test("something that isn't a website is explained", async () => {
  const [status, error] = await problem(await post({ website: "my shop", mayUse: true }));
  expect(status).toBe(400);
  expect(error).toEqual({
    code: "VALIDATION_FAILED",
    message: "Enter a website like yourbusiness.in",
    fields: { website: "Enter a website like yourbusiness.in" },
  });
});

test.each([
  ["another field", { website: "a.in", mayUse: true, account_id: "account-b" }],
  ["a website without the owner's word", { website: "a.in" }],
  ["the box left empty", { website: "a.in", mayUse: false }],
  ["nothing", {}],
  ["broken JSON", "{"],
])("%s is refused", async (_, body) => {
  expect((await post(body)).status).toBe(400);
  expect(insert).not.toHaveBeenCalled();
});

test("signed-out visitors are refused", async () => {
  getUser.mockResolvedValue({ data: { user: null } });
  expect(await problem(await post({ website: "a.in", mayUse: true }))).toMatchObject([
    401,
    { code: "UNAUTHORIZED" },
  ]);
  expect(insert).not.toHaveBeenCalled();
});

test("other websites can't send it, and a missing setting closes the door", async () => {
  expect(
    await problem(await post({ website: "a.in", mayUse: true }, "https://evil.test")),
  ).toMatchObject([403, { code: "FORBIDDEN" }]);
  vi.stubEnv("APP_URL", undefined);
  expect((await post({ website: "a.in", mayUse: true })).status).toBe(403);
  expect(getUser).not.toHaveBeenCalled();
});

test("the plan's limit is said in plain words", async () => {
  insert.mockReturnValue({ data: null, error: { message: "LIMIT_REACHED", code: "P0001" } });
  expect(await problem(await post({ website: "a.in", mayUse: true }))).toMatchObject([
    409,
    { code: "LIMIT_REACHED", message: "Your plan doesn't allow more bots." },
  ]);
});

test("an owner whom we haven't let in reads that they wait", async () => {
  insert.mockReturnValue({ data: null, error: { message: "WAITING", code: "P0001" } });
  expect(await problem(await post({ website: "a.in", mayUse: true }))).toMatchObject([
    403,
    {
      code: "WAITING",
      message: "Your place isn't ready yet. You get an email when you can start.",
    },
  ]);
  expect(called()).toEqual([]);
});

test("after 5 deleted bots the owner reads when the next one can be made", async () => {
  insert.mockReturnValue({ data: null, error: { message: "TOO_SOON", code: "P0001" } });
  expect(await problem(await post({ website: "a.in", mayUse: true }))).toMatchObject([
    429,
    { message: "You've deleted 5 bots in 24 hours. Please try again tomorrow." },
  ]);
});

test("a surprise shows nothing inside, and the log has no owner text", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  insert.mockReturnValue({ data: null, error: { message: "secret-shop.in broke", code: "23514" } });
  const response = await post({ website: "secret-shop.in", mayUse: true });
  expect(await problem(response)).toEqual([
    500,
    { code: "INTERNAL", message: "Something went wrong. Please try again." },
  ]);
  expect(log.mock.calls[0]?.[0]).toContain("23514");
  expect(log.mock.calls[0]?.[0]).not.toContain("secret-shop");
});

test("the owner's word is kept first, then learning starts at once, for the new bot in the owner's account", async () => {
  await post({ website: "priyasarees.in", mayUse: true });
  expect(called()).toEqual([
    ["confirm_website", { p_account_id: "account-a", p_bot_id: "bot-1" }],
    ["create_job", { p_account_id: "account-a", p_bot_id: "bot-1", p_type: "learn_site" }],
  ]);
  expect(queueSend.mock.calls).toEqual([[{ type: "discover", jobId: "job-1" }]]);
});

test("when the queue refuses, the bot stays and the run says it didn't start", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  queueSend.mockRejectedValue(new Error("secret-shop.in is over the limit"));
  const response = await post({ website: "secret-shop.in", mayUse: true });
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ botId: "bot-1", jobId: "job-1" });
  expect(called()[2]).toMatchObject(["fail_job", { p_job_id: "job-1", p_error: "not_started" }]);
  expect(log.mock.calls.join()).toContain("queue_refused");
  expect(log.mock.calls.join()).not.toMatch(/secret-shop|sb_secret/);
});

test.each([
  [
    "the database refuses the run",
    () => Object.assign(functions, { create_job: new Error("TOO_SOON") }),
  ],
  [
    "the owner's word can't be kept",
    () => Object.assign(functions, { confirm_website: new Error("NOT_FOUND") }),
  ],
  ["the secret key is missing", () => vi.stubEnv("SUPABASE_SECRET_KEY", undefined)],
])("when %s, the bot is still saved", async (_, breakIt) => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  breakIt();
  const response = await post({ website: "secret-shop.in", mayUse: true });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ botId: "bot-1", publicKey: "pk_1", jobId: null });
  expect(queueSend).not.toHaveBeenCalled();
  expect(log.mock.calls.join()).toContain("learning_not_started");
  expect(log.mock.calls.join()).not.toMatch(new RegExp(`secret-shop|${secretKey}`));
});
