import { afterEach, expect, test, vi } from "vitest";
import { errorCode, fakeEdge, ids, newIp, send } from "./fakes";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const png = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 1, 2, 3);
/** A name of its own for every test, because copies are kept. */
const newLogo = () => {
  const name = `${crypto.randomUUID()}.png`;
  return { name, path: `/logo/${ids.bot}/${name}` };
};

test("a logo comes from the store once, then from Cloudflare's copy, and browsers keep it", async () => {
  const { name, path } = newLogo();
  const edge = fakeEdge({ [name]: () => new Response(png, { headers: { "x-secret": "1" } }) });
  for (let i = 0; i < 2; i++) {
    const response = await send(`${path}${i ? "?again=1" : ""}`);
    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(png);
    const headers = Object.fromEntries(response.headers);
    expect(headers).toMatchObject({
      "content-type": "image/png",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; frame-ancestors 'none'; sandbox",
      "cache-control": "public, max-age=31536000, immutable",
    });
    expect(headers).not.toHaveProperty("x-secret");
  }
  expect(edge.calls).toHaveLength(1);
  const [call] = edge.calls;
  expect(call?.url).toBe(`https://db.example/storage/v1/object/logos/${ids.bot}/${name}`);
  expect(call?.headers.get("apikey")).toBeTruthy();
});

const file = "55555555-5555-4555-8555-555555555555";
test.each([
  "/logo",
  "/logo/",
  `/logo/${ids.bot}`,
  `/logo/${ids.bot}/`,
  `/logo/${ids.bot}/${file}`,
  `/logo/${ids.bot}/${file}.svg`,
  `/logo/${ids.bot}/${file}.png/more`,
  `/logo/${ids.bot}/${file.toUpperCase().replace("5", "A")}.png`,
  `/logo/${ids.bot}%2F${file}.png`,
  `/logo/${ids.bot}/%35${file.slice(1)}.png`,
  `/logo/..%2Fprivate-files/${file}.png`,
  `/logo/%2e%2e/private-files/pdf/${file}.png`,
  `/logo/private-files/${file}.png`,
  `/logo/${ids.bot}/${"5".repeat(9000)}.png`,
])("%s asks nobody", async (path) => {
  const edge = fakeEdge();
  const response = await send(path);
  expect(response.status).toBe(404);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(edge.calls).toHaveLength(0);
});

test.each([
  [404, { statusCode: "404", error: "not_found", message: "Object not found" }],
  [400, { statusCode: "404", error: "Bucket not found", message: "Bucket not found" }],
  [400, { code: "NoSuchKey", message: "Object not found" }],
])(
  "no such logo, or no bucket yet (%s %j): a plain no, kept for a minute",
  async (status, body) => {
    const { name, path } = newLogo();
    const edge = fakeEdge({ [name]: () => Response.json(body, { status }) });
    for (let i = 0; i < 2; i++) {
      const response = await send(path);
      expect(response.status).toBe(404);
      expect(response.headers.get("cache-control")).toBe("public, max-age=60");
      expect(await errorCode(response)).toBe("NOT_FOUND");
    }
    expect(edge.calls).toHaveLength(1);
  },
);

test("a store in trouble is never remembered, and the log has no name", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const { name, path } = newLogo();
  for (const broken of [
    () => Response.json({ statusCode: "500", message: `${name} broke` }, { status: 500 }),
    () => new Response("<h1>", { status: 502 }),
    () => Promise.reject(new Error(`${name} is down`)),
  ]) {
    fakeEdge({ [name]: broken });
    const response = await send(path);
    expect(response.status).toBe(500);
    expect(response.headers.get("cache-control")).toBe("no-store");
  }
  expect(log).toHaveBeenCalledTimes(3);
  const logged = String(log.mock.calls);
  expect(logged).toContain('"route":"GET /logo/:bot/:file"');
  expect(logged).not.toContain(name);
  expect(logged).not.toContain(ids.bot);

  fakeEdge({ [name]: () => new Response(png) });
  expect((await send(path)).status).toBe(200);
});

test("only a logo we have no copy of counts for the speed limit", async () => {
  const { name, path } = newLogo();
  const edge = fakeEdge({ [name]: () => new Response(png) });
  const limit = vi.fn(async () => ({ success: false }));
  const limits = { REQUESTS_PER_IP: { limit } };
  const ip = newIp();
  const refused = await send(path, { ip }, { limits });
  expect(refused.status).toBe(429);
  expect(refused.headers.get("cache-control")).toBe("no-store");
  expect(edge.calls).toHaveLength(0);
  expect(limit).toHaveBeenCalledWith({ key: ip });

  await send(path);
  expect((await send(path, { ip }, { limits })).status).toBe(200);
  expect(limit).toHaveBeenCalledOnce();
});

test("a cache that fails costs only the copy", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(caches.default, "match").mockRejectedValue(new Error("cache down"));
  vi.spyOn(caches.default, "put").mockRejectedValue(new Error("cache down"));
  const { name, path } = newLogo();
  fakeEdge({ [name]: () => new Response(png) });
  expect((await send(path)).status).toBe(200);
});
