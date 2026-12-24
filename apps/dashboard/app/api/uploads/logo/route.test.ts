// @vitest-environment node
import { limits } from "@plugreply/shared/limits";
import { beforeEach, expect, test, vi } from "vitest";
import { answers, step } from "../../../../test/fake-db";
import {
  called,
  getUser,
  problem,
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
const uuid = "0b0a3d0e-7a51-4b0e-9d4e-222222222222";
/** A real picture of one dot. */
const png =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const post = (body: BodyInit | null, origin = "https://app.test") =>
  POST(
    new Request("https://app.test/api/uploads/logo", {
      method: "POST",
      headers: { Origin: origin },
      body,
      duplex: "half",
    } as RequestInit),
  );
const upload = (more: object = {}) => post(JSON.stringify({ botId, png, ...more }));
const refused = [400, { code: "VALIDATION_FAILED", message: expect.stringMatching(/choose/) }];
const base64 = (text: string) => Buffer.from(text).toString("base64");
const names = (...all: string[]) => all.map((letter) => `${letter.repeat(8)}${uuid.slice(8)}.png`);

/** The look that is saved when the old logos are cleared away. */
let look: unknown;
beforeEach(() => {
  startServer();
  look = {};
  vi.spyOn(crypto, "randomUUID").mockReturnValue(uuid);
  answers.bots = (query) => {
    expect(step(query, "eq")).toEqual(["id", botId]);
    return { data: { id: botId, account_id: "account-a", status: "ready", look } };
  };
});

test("a logo is kept in the bot's own folder, under a random name, and the answer is its path", async () => {
  storage.names = [`${uuid}.png`];
  const response = await upload();
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ logoUrl: `/logo/${botId}/${uuid}.png` });
  const [[saved, bytes] = [], [listed, asked] = [], ...more] = called();
  expect(saved).toBe(`POST logos/${botId}/${uuid}.png`);
  expect(Buffer.from(bytes).toString("base64")).toBe(png);
  expect(listed).toBe("POST list/logos");
  expect(asked).toMatchObject({
    prefix: botId,
    limit: 100,
    sortBy: { column: "created_at", order: "desc" },
  });
  expect(more).toEqual([]);
});

test("older logos go, but never the one before, the saved one, the new one or one that came later", async () => {
  const [later, before, a, saved, b] = names("e", "f", "b", "c", "d");
  look = { logoUrl: `/logo/${botId}/${saved}` };
  storage.names = [later, `${uuid}.png`, before, a, saved, b] as string[];
  expect((await upload()).status).toBe(200);
  expect(called().slice(2)).toEqual([
    ["DELETE logos", { prefixes: [`${botId}/${a}`, `${botId}/${b}`] }],
  ]);
});

test("nothing is removed when only the one before and the saved one are older, or the new one isn't in the list", async () => {
  const [before, saved] = names("f", "c") as [string, string];
  look = { logoUrl: `/logo/${botId}/${saved}` };
  storage.names = [`${uuid}.png`, before, saved];
  await upload();
  storage.names = names("a", "b", "d");
  await upload();
  expect(called().filter(([name]) => name.startsWith("DELETE"))).toEqual([]);
});

test("when clearing away fails at any point, the new logo counts, and the log has no address", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  storage.names = [`${uuid}.png`, ...names("a", "b")];
  for (const breaks of ["/list/logos", "/object/logos", "look"]) {
    storage.breaks = breaks;
    const { bots } = answers;
    if (breaks === "look") {
      answers.bots = (query) =>
        step(query, "select")?.[0] === "look"
          ? { error: { name: "PostgrestError", code: "57014" } }
          : (bots?.(query) ?? {});
    }
    expect((await upload()).status).toBe(200);
  }
  expect(log).toHaveBeenCalledTimes(3);
  expect(String(log.mock.calls)).toContain("logos_not_removed");
  expect(String(log.mock.calls)).not.toMatch(new RegExp(`${botId}|${uuid}|${secretKey}`));
});

test("a store that doesn't take the logo: an error, and nothing is removed", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(crypto.randomUUID).mockRestore();
  storage.broken = 9;
  expect(await problem(await upload())).toMatchObject([500, { code: "INTERNAL" }]);
  expect(called()).toHaveLength(1);
  const file = called()[0]?.[0].split("/").at(-1);
  expect(file).toMatch(/^[0-9a-f-]{36}\.png$/);
  expect(String(log.mock.calls)).toContain("FileError");
  expect(String(log.mock.calls)).not.toMatch(new RegExp(`${botId}|${file}|${secretKey}`));
});

test.each<[string, unknown]>([
  ["empty", ""],
  ["not base64", "<svg>"],
  ["an address", `data:image/png;base64,${png}`],
  ["an SVG", base64(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`)],
  ["HTML", base64("<!doctype html><script>alert(1)</script>".padEnd(100))],
  ["a JPEG", base64(`\xff\xd8\xff\xe0${"x".repeat(100)}`)],
  ["cut off", png.slice(0, 60)],
  ["over the limit", "A".repeat(Math.ceil(limits.logoBytes / 3) * 4 + 4)],
  ["no text", 7],
])("a picture that is %s is refused before anything is kept", async (_what, wrong) => {
  expect((await upload({ png: wrong })).status).toBe(400);
  expect(called()).toEqual([]);
});

test("a body that never ends is read only up to the limit", async () => {
  let sent = 0;
  const endless = new ReadableStream({
    pull(controller) {
      sent += 10_000;
      controller.enqueue(new Uint8Array(10_000).fill(65));
    },
  });
  expect(await problem(await post(endless))).toMatchObject(refused);
  expect(sent).toBeLessThan(limits.logoBytes * 2);
});

test("other fields and other bodies are refused", async () => {
  expect((await upload({ accountId: "account-b" })).status).toBe(400);
  expect((await upload({ botId: "bot-1" })).status).toBe(400);
  expect((await upload({ botId: `${botId}/../x` })).status).toBe(400);
  for (const body of [null, "", "null", "[]", "{"]) expect((await post(body)).status).toBe(400);
  expect(called()).toEqual([]);
});

test("another owner's bot, no sign-in and other websites are refused", async () => {
  answers.bots = () => ({ data: null });
  expect(await problem(await upload())).toMatchObject([404, { code: "NOT_FOUND" }]);
  expect((await post(JSON.stringify({ botId, png }), "https://evil.test")).status).toBe(403);
  getUser.mockResolvedValue({ data: { user: null } });
  expect((await upload()).status).toBe(401);
  expect(called()).toEqual([]);
});
