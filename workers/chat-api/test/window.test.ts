import { afterEach, expect, test, vi } from "vitest";
import { env as local } from "../src/env";
import { fakeEdge, inOneMinute, newIp, newKey, send, withWaiting } from "./fakes";

afterEach(() => void vi.unstubAllGlobals());

const parents = (response: Response) =>
  /frame-ancestors ([^;]*);/.exec(response.headers.get("content-security-policy") ?? "")?.[1];

test("only the owner's websites and their www forms may show the window", async () => {
  fakeEdge();
  const response = await send(`/w/${newKey()}`);
  expect(response.status).toBe(200);
  expect(parents(response)).toBe(
    "https://yourshop.in https://www.yourshop.in https://blog.yourshop.in https://www.blog.yourshop.in",
  );
});

test("opening the window, on a website or as a try-out, doesn't make the bot live", async () => {
  const edge = fakeEdge();
  await send(`/w/${newKey()}`);
  await send(`/w/${newKey()}?preview=1`);
  expect(edge.to("resolve_bot")).toHaveLength(2);
  expect(edge.to("mark_bot_seen")).toHaveLength(0);
});

test("Google never shows a chat window", async () => {
  fakeEdge();
  for (const query of ["", "?preview=1"]) {
    const response = await send(`/w/${newKey()}${query}`);
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
  }
});

test("a try-out shows only in our dashboard", async () => {
  fakeEdge();
  const response = await send(`/w/${newKey()}?preview=1`);
  expect(parents(response)).toBe("https://app.example");
  expect(await response.text()).toContain('data-preview="true"');
});

test.each(["?preview=0", "?preview=true", "?preview", "?Preview=1", "?look=1"])(
  "%s is a real chat: only on the owner's websites, and no try-out",
  async (query) => {
    fakeEdge();
    const response = await send(`/w/${newKey()}${query}`);
    expect(parents(response)).not.toContain("https://app.example");
    expect(await response.text()).toContain('data-preview="false"');
  },
);

test("a bot without a website shows nowhere, and localhost only on a computer", async () => {
  fakeEdge({ resolve_bot: () => Response.json([{ allowed_domains: [] }]) });
  expect(parents(await send(`/w/${newKey()}`))).toBe("'none'");
  const here = await send(`/w/${newKey()}`, {}, { settings: local });
  expect(parents(here)).toBe("http://localhost:* http://127.0.0.1:*");
});

test("the page is what the window's script expects, with nothing inline and no text of the bot", async () => {
  fakeEdge();
  const key = newKey();
  const response = await send(`/w/${key}`);
  const html = await response.text();
  expect(response.headers.get("content-type")).toMatch(/^text\/html/);
  expect(html).toContain(
    `<div id="app" data-key="${key}" data-turnstile="0xSITEKEY" data-privacy="https://app.example/privacy" data-preview="false"></div>`,
  );
  expect(html).toContain('<script type="module" src="/window/window.js"></script>');
  expect(html).toContain('<link rel="stylesheet" href="/window/window.css">');
  expect(html.match(/<script/g)).toHaveLength(1);
  expect(html).not.toMatch(/<style|style=|Asha|Kaveri|Vanakkam/);

  const policy = response.headers.get("content-security-policy");
  expect(policy).toContain("script-src 'self' https://challenges.cloudflare.com;");
  expect(policy).toContain("frame-src https://challenges.cloudflare.com;");
  expect(policy).toContain("style-src 'self';");
  expect(policy).not.toContain("unsafe");
  expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  expect(response.headers.get("referrer-policy")).toBe("strict-origin");
});

test("an unknown or paused bot, or a false key, is an empty page", async () => {
  fakeEdge({ resolve_bot: () => Response.json([]) });
  for (const key of [newKey(), "pk_%22%3E%3Cscript%3E"]) {
    const response = await send(`/w/${key}`);
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("");
  }
});

test("when the database is down the visitor reads words, not code", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  fakeEdge({ resolve_bot: () => Promise.reject(new Error("down")) });
  const response = await send(`/w/${newKey()}`);
  expect(response.status).toBe(500);
  expect(await response.text()).toBe("Chat is busy, please try again in a minute.");
});

test(
  "one internet address opens 60 windows a minute, and false keys don't use them up",
  withWaiting,
  async () => {
    const edge = fakeEdge();
    const ip = newIp();
    const statuses: number[] = [];
    await inOneMinute(async () => {
      for (let i = 0; i < 61; i++) expect((await send(`/w/nonsense${i}`, { ip })).status).toBe(404);
      expect(edge.calls).toHaveLength(0);
      for (let i = 0; i < 61; i++) statuses.push((await send(`/w/${newKey()}`, { ip })).status);
    });
    expect(statuses).toEqual([...Array(60).fill(200), 429]);
  },
);
