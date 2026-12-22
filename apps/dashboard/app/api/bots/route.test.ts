// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { POST } from "./route";

const getUser = vi.fn();
const insert = vi.fn();
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }));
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
const problem = async (response: Response) => [response.status, (await response.json()).error];

beforeEach(() => {
  getUser.mockReset();
  vi.stubEnv("APP_URL", "https://app.test");
  getUser.mockResolvedValue({ data: { user: { id: "owner-a" } } });
  insert.mockReset().mockReturnValue({ data: { id: "bot-1", public_key: "pk_1" }, error: null });
});

test("a website makes a bot in the owner's own account", async () => {
  const response = await post({ website: "http://WWW.PriyaSarees.in/shop" });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ botId: "bot-1", publicKey: "pk_1" });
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
  await post({ website: `${"a".repeat(60)}.${"b".repeat(60)}.in` });
  const { name, store_name } = insert.mock.lastCall?.[0] ?? {};
  expect([name.length, store_name.length]).toEqual([40, 60]);
  expect(name.endsWith(" Help")).toBe(true);
});

test("something that isn't a website is explained", async () => {
  const [status, error] = await problem(await post({ website: "my shop" }));
  expect(status).toBe(400);
  expect(error).toEqual({
    code: "VALIDATION_FAILED",
    message: "That doesn't look like a website address. Try yourbusiness.in",
    fields: { website: "That doesn't look like a website address. Try yourbusiness.in" },
  });
});

test.each([
  ["another field", { website: "a.in", account_id: "account-b" }],
  ["nothing", {}],
  ["broken JSON", "{"],
])("%s is refused", async (_, body) => {
  expect((await post(body)).status).toBe(400);
  expect(insert).not.toHaveBeenCalled();
});

test("signed-out visitors are refused", async () => {
  getUser.mockResolvedValue({ data: { user: null } });
  expect(await problem(await post({ website: "a.in" }))).toMatchObject([
    401,
    { code: "UNAUTHORIZED" },
  ]);
  expect(insert).not.toHaveBeenCalled();
});

test("other websites can't send it, and a missing setting closes the door", async () => {
  expect(await problem(await post({ website: "a.in" }, "https://evil.test"))).toMatchObject([
    403,
    { code: "FORBIDDEN" },
  ]);
  vi.stubEnv("APP_URL", undefined);
  expect((await post({ website: "a.in" })).status).toBe(403);
  expect(getUser).not.toHaveBeenCalled();
});

test("the plan's limit is said in plain words", async () => {
  insert.mockReturnValue({ data: null, error: { message: "LIMIT_REACHED", code: "P0001" } });
  expect(await problem(await post({ website: "a.in" }))).toMatchObject([
    409,
    { code: "LIMIT_REACHED", message: "You already have all the bots in your plan." },
  ]);
});

test("a surprise shows nothing inside, and the log has no owner text", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  insert.mockReturnValue({ data: null, error: { message: "secret-shop.in broke", code: "23514" } });
  const response = await post({ website: "secret-shop.in" });
  expect(await problem(response)).toEqual([
    500,
    { code: "INTERNAL", message: "Something went wrong. Please try again." },
  ]);
  expect(log.mock.calls[0]?.[0]).toContain("23514");
  expect(log.mock.calls[0]?.[0]).not.toContain("secret-shop");
});
