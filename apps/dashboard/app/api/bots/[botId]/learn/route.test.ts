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
const learn = (body: unknown = {}, { id = botId, origin = "https://app.test" } = {}) =>
  POST(
    new Request(`https://app.test/api/bots/${id}/learn`, {
      method: "POST",
      headers: { Origin: origin },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ botId: id }) },
  );
const bots = vi.fn<(query: Query) => { data?: unknown; error?: unknown }>();
const own = (status: string) => ({
  data: { id: botId, account_id: "account-a", status, website_url: "https://a.in" },
});

beforeEach(() => {
  startServer();
  answers.bots = bots.mockReset().mockReturnValue(own("ready"));
});

test.each([
  ["learning", "learn_site"],
  ["ready", "relearn_site"],
])("a bot that is %s starts a run of %s", async (status, type) => {
  bots.mockReturnValue(own(status));
  const response = await learn();
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ jobId: "job-1" });
  expect(bots.mock.calls[0]?.[0].steps).toContainEqual(["eq", "id", botId]);
  expect(called()).toEqual([
    ["create_job", { p_account_id: "account-a", p_bot_id: botId, p_type: type }],
  ]);
  expect(queueSend.mock.calls).toEqual([[{ type: "discover", jobId: "job-1" }]]);
});

test("another owner's bot isn't found, and the secret key is never used", async () => {
  bots.mockReturnValue({ data: null }); // row-level security hides it
  expect(await problem(await learn())).toMatchObject([404, { code: "NOT_FOUND" }]);
  expect(await problem(await learn({}, { id: "1 or 1=1" }))).toMatchObject([
    404,
    { code: "NOT_FOUND" },
  ]);
  expect(bots).toHaveBeenCalledOnce();
  expect(called()).toEqual([]);
  expect(queueSend).not.toHaveBeenCalled();
});

test("signed-out visitors and other websites are refused", async () => {
  expect((await learn({}, { origin: "https://evil.test" })).status).toBe(403);
  getUser.mockResolvedValue({ data: { user: null } });
  expect((await learn()).status).toBe(401);
  expect(bots).not.toHaveBeenCalled();
  expect(called()).toEqual([]);
});

test.each([
  ["JOB_RUNNING", 409, /still learning/],
  ["TOO_SOON", 429, /once an hour/],
  ["NOT_FOUND", 404, /couldn't find/],
  ["NOT_CONFIRMED", 403, /open this page again/],
])("%s is said in plain words", async (code, status, words) => {
  functions.create_job = new Error(code);
  const [got, error] = await problem(await learn());
  expect([got, error.code]).toEqual([status, code]);
  expect(error.message).toMatch(words);
  expect(queueSend).not.toHaveBeenCalled();
});

test("a bot from before we asked keeps the owner's word, then learns", async () => {
  expect((await learn({ mayUse: true, address: "https://a.in" })).status).toBe(200);
  expect(called()).toEqual([
    ["confirm_website", { p_account_id: "account-a", p_bot_id: botId }],
    ["create_job", { p_account_id: "account-a", p_bot_id: botId, p_type: "relearn_site" }],
  ]);
});

test.each([
  ["another address", { mayUse: true, address: "https://old.in" }],
  ["no address", { mayUse: true }],
])("a yes said beside %s isn't kept for this one", async (_, body) => {
  expect(await problem(await learn(body))).toMatchObject([403, { code: "NOT_CONFIRMED" }]);
  expect(called()).toEqual([]);
});

test("a new address is saved before the run starts", async () => {
  bots.mockReturnValue(own("learning"));
  expect((await learn({ website: "https://WWW.New.in/shop", mayUse: true })).status).toBe(200);
  expect(called().map(([name]) => name)).toEqual([
    "change_website",
    "confirm_website",
    "create_job",
  ]);
  expect(called()[0]?.[1]).toEqual({
    p_account_id: "account-a",
    p_bot_id: botId,
    p_host: "www.new.in",
  });
});

test("when it is too soon, the owner hears that the address is saved, with words that fit the same address too", async () => {
  functions.create_job = new Error("TOO_SOON");
  const [status, error] = await problem(await learn({ website: "new.in", mayUse: true }));
  expect([status, error.code]).toEqual([429, "TOO_SOON"]);
  expect(error.message).toMatch(/^Your address is saved.*once an hour, and 10 times a day/);
  expect(error.message).not.toMatch(/new|tomorrow|today/);
  functions.create_job = new Error("JOB_RUNNING");
  expect((await problem(await learn({ website: "new.in", mayUse: true })))[1].message).toMatch(
    /still learning/,
  );
});

test("when the database fails nothing starts, and only its code is logged", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  bots.mockReturnValue({ error: { code: "57014", message: "secret-shop.in" } });
  expect(await problem(await learn())).toMatchObject([500, { code: "INTERNAL" }]);
  expect(called()).toEqual([]);
  expect(log.mock.calls.join()).toContain("57014");
  expect(log.mock.calls.join()).not.toContain("secret-shop");
});

test("the address of a bot that knows its website stays, and no run starts", async () => {
  functions.change_website = new Error("HAS_PAGES");
  const [status, error] = await problem(await learn({ website: "new.in", mayUse: true }));
  expect([status, error.code]).toEqual([409, "HAS_PAGES"]);
  expect(error.message).toMatch(/can't change/);
  expect(called()).toHaveLength(1);
  expect(queueSend).not.toHaveBeenCalled();
});

test("without room for the new address, the owner hears where to make some", async () => {
  functions.change_website = new Error("LIMIT_REACHED");
  const [status, error] = await problem(await learn({ website: "new.in", mayUse: true }));
  expect([status, error.code]).toEqual([409, "LIMIT_REACHED"]);
  expect(error.message).toMatch(/^Your bot already has 3 website addresses. Remove one/);
  expect(called()).toHaveLength(1);
});

test.each([
  ["an account", { account_id: "account-b" }],
  ["a bot", { botId: "bot-b" }],
  ["something that isn't a website", { website: "my shop", mayUse: true }],
  ["a new address without the owner's word", { website: "new.in" }],
  ["a new address with the box left empty", { website: "new.in", mayUse: false }],
  ["a word that isn't a tick", { mayUse: "yes" }],
  ["nothing", null],
])("%s in the body is refused", async (_, body) => {
  expect((await learn(body)).status).toBe(400);
  expect(called()).toEqual([]);
});
