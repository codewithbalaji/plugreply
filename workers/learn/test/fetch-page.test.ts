import { expect, test, vi } from "vitest";
import {
  AskedToWait,
  createVisitor,
  isPublicAddress,
  retryAfter,
  type VisitorOptions,
} from "../src/fetch-page";
import { fakeInternet, type Site } from "./fakes";

const home = "https://priya.example.in/";
const couldNotOpen = { ok: false, reason: "could_not_open", retry: false };
const tryLater = { ok: false, reason: "could_not_open", retry: true };
const noAnswer = { ...tryLater, silent: true };

function visitorFor(
  site: Site,
  more: Partial<VisitorOptions> = {},
  dns?: Record<string, string[]>,
) {
  const internet = fakeInternet(site, dns);
  const visitor = createVisitor({
    fetch: internet.fetch,
    site: "priya.example.in",
    appUrl: "https://app.example",
    requests: 50,
    wait: async () => {},
    timeoutMs: 200,
    ...more,
  });
  return { visitor, internet };
}

test("opens a web page, says who we are and sends no cookies", async () => {
  const { visitor, internet } = visitorFor({ "priya.example.in/": "hello" });
  const opened = await visitor.open(home, "page");
  expect(opened.ok && new TextDecoder().decode(opened.body)).toBe("hello");
  expect(internet.headers[0]?.get("user-agent")).toBe(
    "BellReplyBot/1.0 (+https://app.example/bot)",
  );
  expect([...(internet.headers[0]?.keys() ?? [])]).toEqual(["accept", "user-agent"]);
});

test.each([
  "ftp://priya.example.in/",
  "file:///etc/passwd",
  "https://priya.example.in:8080/",
  "https://user:pass@priya.example.in/",
  "http://127.0.0.1/",
  "http://2130706433/",
  "http://0x7f.1/",
  "http://017700000001/",
  "http://[::1]/",
  "http://[::ffff:10.0.0.1]/",
  "http://localhost/",
  "http://localhost./",
  "http://shop.localhost/",
  "http://metadata.google.internal/",
  "http://printer.local/",
])("never asks for %s", async (address) => {
  const { visitor, internet } = visitorFor({});
  expect(await visitor.open(address, "page")).toEqual(couldNotOpen);
  expect(internet.requests).toBe(0);
});

test.each([
  ["10.0.0.5"],
  ["93.184.216.34", "192.168.1.1"], // one bad address is enough
  ["::ffff:127.0.0.1"],
  ["fd00::1"],
  [],
])("refuses a name that leads to %s", async (...addresses) => {
  const { visitor, internet } = visitorFor(
    { "priya.example.in/": "x" },
    {},
    { "priya.example.in": addresses },
  );
  expect(await visitor.open(home, "page")).toEqual(couldNotOpen);
  expect(internet.visits).toEqual([]);
});

test("refuses when the name lookup fails", async () => {
  for (const answer of [
    () => Response.json({ Status: 2 }),
    () => new Response("", { status: 500 }),
  ]) {
    const { visitor } = visitorFor({}, { fetch: (async () => answer()) as typeof fetch });
    expect(await visitor.open(home, "page")).toEqual(noAnswer);
  }
});

test("knows public addresses from special ones", () => {
  const special =
    "0.0.0.0 10.1.2.3 100.64.0.1 100.127.255.255 127.0.0.1 169.254.169.254 172.16.0.1 172.31.255.255 192.0.0.1 192.0.2.1 192.88.99.1 192.168.0.1 198.18.0.1 198.19.255.255 198.51.100.1 203.0.113.1 224.0.0.1 255.255.255.255 :: ::1 ::ffff:8.8.8.8 ::ffff:7f00:1 64:ff9b::1 100::1 fc00::1 fd12::1 fe80::1 ff02::1 2001::1 2001:db8::1 2002:7f00:1:: 3fff:1::1 nonsense";
  for (const ip of special.split(" ")) expect(isPublicAddress(ip), ip).toBe(false);
  const open =
    "8.8.8.8 100.63.255.255 100.128.0.1 172.15.0.1 172.32.0.1 198.20.0.1 223.255.255.255 2606:4700::6810:84e5 2001:4860:4860::8888 2400:cb00::1";
  for (const ip of open.split(" ")) expect(isPublicAddress(ip), ip).toBe(true);
});

test("stays on the bot's website, with or without www", async () => {
  const { visitor } = visitorFor({
    "priya.example.in/": { status: 301, headers: { location: "https://www.priya.example.in/hi" } },
    "www.priya.example.in/hi": "hello",
  });
  const opened = await visitor.open(home, "page");
  expect(opened.ok && opened.url.href).toBe("https://www.priya.example.in/hi");
  expect(await visitor.open("https://shop.priya.example.in/", "page")).toEqual({
    ok: false,
    reason: "other_site",
    host: "shop.priya.example.in",
    retry: false,
  });
});

test("does not follow a redirect to another website or a private place", async () => {
  const to = (location: string) => ({ status: 302, headers: { location } });
  const { visitor, internet } = visitorFor({
    "priya.example.in/other": to("https://evil.example.com/"),
    "priya.example.in/inside": to("http://169.254.169.254/latest"),
    "priya.example.in/port": to("https://priya.example.in:8443/"),
  });
  expect(await visitor.open(`${home}other`, "page")).toMatchObject({
    reason: "other_site",
    host: "evil.example.com",
  });
  expect(await visitor.open(`${home}inside`, "page")).toEqual(couldNotOpen);
  expect(await visitor.open(`${home}port`, "page")).toEqual(couldNotOpen);
  expect(internet.visits).toHaveLength(3);
});

test("checks where the name leads again after a redirect", async () => {
  const { visitor, internet } = visitorFor(
    {
      "priya.example.in/": { status: 301, headers: { location: "https://www.priya.example.in/" } },
    },
    {},
    { "www.priya.example.in": ["10.0.0.1"] },
  );
  expect(await visitor.open(home, "page")).toEqual(couldNotOpen);
  expect(internet.visits).toEqual([home]);
});

test("follows 3 redirects and not a fourth", async () => {
  const to = (path: string) => ({ status: 302, headers: { location: path } });
  const { visitor, internet } = visitorFor({
    "priya.example.in/1": to("/2"),
    "priya.example.in/2": to("/3"),
    "priya.example.in/3": to("/4"),
    "priya.example.in/4": "end",
    "priya.example.in/0": to("/1"),
  });
  expect((await visitor.open(`${home}1`, "page")).ok).toBe(true);
  internet.visits.length = 0;
  expect(await visitor.open(`${home}0`, "page")).toEqual(couldNotOpen);
  expect(internet.visits).toHaveLength(4);
});

test("one time limit covers the answer and the body", async () => {
  const never = new Promise<Response>(() => {});
  const { visitor } = visitorFor({
    "priya.example.in/silent": () => never,
    "priya.example.in/slow": () =>
      new Response(new ReadableStream({ start: (c) => c.enqueue(new Uint8Array(10)) }), {
        headers: { "content-type": "text/html" },
      }),
  });
  expect(await visitor.open(`${home}silent`, "page")).toEqual(noAnswer);
  expect(await visitor.open(`${home}slow`, "page")).toEqual(noAnswer);
});

test("counts 2 MB while reading, whatever Content-Length says", async () => {
  let sent = 0;
  const endless = () =>
    new Response(
      new ReadableStream({
        pull(c) {
          sent += 65536;
          c.enqueue(new Uint8Array(65536));
        },
      }),
      { headers: { "content-type": "text/html", "content-length": "10" } },
    );
  const { visitor } = visitorFor({
    "priya.example.in/big": endless,
    "priya.example.in/fits": { body: new Uint8Array(2 * 1024 * 1024) },
  });
  expect(await visitor.open(`${home}big`, "page")).toEqual({
    ok: false,
    reason: "too_big",
    retry: false,
  });
  expect(sent).toBeLessThan(3 * 1024 * 1024);
  expect((await visitor.open(`${home}fits`, "page")).ok).toBe(true);
});

test("reads web pages only, lists only from a sitemap, and any robots.txt", async () => {
  const { visitor } = visitorFor({
    "priya.example.in/pdf": { type: "application/pdf", body: "x" },
    "priya.example.in/text": { type: "text/plain", body: "x" },
    "priya.example.in/xml": { type: "Application/XML; charset=utf-8", body: "x" },
    "priya.example.in/html": "x",
    "priya.example.in/gz": { type: "application/gzip", body: "x" },
  });
  const reason = async (path: string, kind: "page" | "robots" | "sitemap") => {
    const opened = await visitor.open(home + path, kind);
    return opened.ok ? "ok" : opened.reason;
  };
  expect(await reason("pdf", "page")).toBe("not_a_page");
  expect(await reason("text", "page")).toBe("not_a_page");
  expect(await reason("html", "page")).toBe("ok");
  expect(await reason("text", "robots")).toBe("ok");
  expect(await reason("html", "robots")).toBe("ok");
  expect(await reason("xml", "sitemap")).toBe("ok");
  expect(await reason("gz", "sitemap")).toBe("not_a_page");
});

test("says what trying again can fix", async () => {
  const status = (code: number) => ({ status: code, body: "" });
  const { visitor } = visitorFor({
    "priya.example.in/404": status(404),
    "priya.example.in/410": status(410),
    "priya.example.in/403": status(403),
    "priya.example.in/503": status(503),
    "priya.example.in/525": status(525),
    "priya.example.in/down": () => Promise.reject(new Error("connection lost")),
  });
  const gone = { ok: false, reason: "gone", retry: false };
  expect(await visitor.open(`${home}404`, "page")).toEqual(gone);
  expect(await visitor.open(`${home}410`, "page")).toEqual(gone);
  expect(await visitor.open(`${home}403`, "page")).toEqual({ ...couldNotOpen, no: true });
  for (const path of ["down", "525"]) {
    expect(await visitor.open(home + path, "page")).toEqual(noAnswer);
  }
  expect(await visitor.open(`${home}503`, "page")).toEqual(tryLater);
});

test("a website that asks us to wait says how long, and the log says who asked", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const ray = { "cf-ray": "8f1a2b3c4d5e6f70-MAA" };
  const visit = async (status: number, headers: Record<string, string> = {}) => {
    const { visitor } = visitorFor({ "priya.example.in/": { status, headers, body: "secret" } });
    const result = await visitor.open(home, "page").catch((error: unknown) => error);
    return [result instanceof AskedToWait ? result.seconds : result, warn.mock.lastCall?.[0]];
  };
  const shopify = { "x-request-id": "abc-1", "retry-after": "60", ...ray };
  expect(await visit(429, shopify)).toEqual([
    60,
    {
      event: "visit_refused",
      kind: "page",
      status: 429,
      requestId: "abc-1",
      retryAfter: "60",
      city: "MAA",
    },
  ]);
  const cloudflare = await visit(429, { "cf-mitigated": "challenge", ...ray });
  expect(cloudflare).toMatchObject([0, { mitigated: "challenge", city: "MAA" }]);
  expect(await visit(403)).toMatchObject([{ no: true }, { status: 403 }]);
  expect(await visit(430)).toMatchObject([0, {}]);
  expect(await visit(503, { "retry-after": "120" })).toMatchObject([120, {}]);
  expect(JSON.stringify(warn.mock.calls)).not.toMatch(/priya|secret/);
  warn.mockRestore();
});

test("reads how long to wait in every form", () => {
  vi.useFakeTimers({ now: new Date("2026-12-23T10:00:00Z") });
  expect(retryAfter("60")).toBe(60);
  expect(retryAfter(" 7 ")).toBe(7);
  expect(retryAfter("Wed, 23 Dec 2026 10:02:00 GMT")).toBe(120);
  expect(retryAfter("Wed, 23 Dec 2026 09:00:00 GMT")).toBe(0);
  expect(retryAfter("9".repeat(400))).toBe(86_400);
  for (const odd of [null, "", "-5", "soon", "NaN"]) expect(retryAfter(odd)).toBe(0);
  vi.useRealTimers();
});

test("waits between visits, looks a name up once and stops at the request limit", async () => {
  const waits: number[] = [];
  const { visitor, internet } = visitorFor(
    { "priya.example.in/": "x" },
    { requests: 4, wait: async (ms) => waits.push(ms) },
  );
  expect((await visitor.open(home, "page")).ok).toBe(true);
  expect((await visitor.open(home, "page")).ok).toBe(true);
  expect(internet.requests).toBe(4); // A, AAAA and two visits
  expect(waits).toEqual([500]);
  expect(await visitor.open(home, "page")).toEqual(noAnswer);
  expect(internet.requests).toBe(4);
});

test("only the made-up shop goes to the test server, and only when there is one", async () => {
  const shop = "https://kaveri-crafts.example/pages/faq?a=1";
  const site = "kaveri-crafts.example";
  const local = visitorFor(
    { "127.0.0.1:8799/pages/faq?a=1": "faq" },
    { site, testOrigin: "http://127.0.0.1:8799" },
  );
  const opened = await local.visitor.open(shop, "page");
  expect(opened.ok && opened.url.href).toBe(shop);

  const dev = visitorFor({}, { site });
  await dev.visitor.open(shop, "page");
  expect(dev.internet.visits).toEqual([shop]);

  const other = visitorFor({ "priya.example.in/": "x" }, { testOrigin: "http://127.0.0.1:8799" });
  await other.visitor.open(home, "page");
  expect(other.internet.visits).toEqual([home]);
});

test("keeps the first 2 MB of a sitemap that is too big", async () => {
  const body = new Uint8Array(3 * 1024 * 1024);
  const { visitor } = visitorFor({ "priya.example.in/map": { type: "text/xml", body } });
  const opened = await visitor.open(`${home}map`, "sitemap");
  expect(opened.ok && opened.body.byteLength).toBe(2 * 1024 * 1024);
});

test("a page that isn't UTF-8 becomes UTF-8, and says so", async () => {
  const old = (start: string) =>
    new Uint8Array([...new TextEncoder().encode(start), 0x43, 0x61, 0x66, 0xe9]); // "Café"
  const { visitor } = visitorFor({
    "priya.example.in/header": { type: "text/html; charset=ISO-8859-1", body: old("") },
    "priya.example.in/meta": { type: "text/html", body: old('<meta charset="windows-1252">') },
    "priya.example.in/odd": { type: "text/html; charset=nonsense", body: "Café" },
    "priya.example.in/utf8": { type: "text/html", body: '<meta charset="utf-8">Café' },
  });
  const read = async (path: string) => {
    const opened = await visitor.open(home + path, "page");
    return opened.ok && new TextDecoder().decode(opened.body);
  };
  expect(await read("header")).toBe("Café");
  expect(await read("meta")).toBe('<meta charset="utf-8">Café');
  expect(await read("odd")).toBe("Café");
  expect(await read("utf8")).toBe('<meta charset="utf-8">Café');
});
