import { expect, test } from "vitest";
import { askForFullPage, isOpenToGoogle, secure as secureFor } from "./security";

const secure = (response: Response) =>
  secureFor(response, "https://db.test/", "https://chat.test", false);

const page = (body: string) =>
  new Response(body, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      ETag: '"1"',
      "Cache-Control": "s-maxage=1",
    },
  });
const codeIn = (response: Response) =>
  response.headers.get("Content-Security-Policy")?.match(/'nonce-([^']+)'/)?.[1];

test("inline scripts get the code that is in the header, files don't", async () => {
  const response = secure(page('<script>a()</script><script src="/b.js"></script>'));
  const code = codeIn(response);
  expect(code).toBeTruthy();
  expect(await response.text()).toBe(
    `<script nonce="${code}">a()</script><script src="/b.js"></script>`,
  );
});

test("every visit gets a new code and is never answered from a saved page", () => {
  const first = secure(page(""));
  expect(codeIn(first)).not.toBe(codeIn(secure(page(""))));
  expect(first.headers.get("ETag")).toBeNull();
  expect(first.headers.get("Cache-Control")).toBe("private, no-cache");

  const again = askForFullPage(
    new Request("https://app.test/", { headers: { "If-None-Match": '"1"', Cookie: "a=1" } }),
  );
  expect(again.headers.get("If-None-Match")).toBeNull();
  expect(again.headers.get("Cookie")).toBe("a=1");
});

test("scripts can't run without the code, and no site can show ours in a frame", () => {
  const header = secure(page("")).headers.get("Content-Security-Policy") ?? "";
  const scripts = header.split("; ").find((part) => part.startsWith("script-src"));
  expect(scripts).not.toContain("unsafe");
  expect(header).toContain("frame-ancestors 'none'");
});

test("a page of ours can show the chat window and the human check, and no other frame", () => {
  const header = secure(page("")).headers.get("Content-Security-Policy") ?? "";
  expect(header.split("; ").filter((part) => /^(frame|child)-src/.test(part))).toEqual([
    "frame-src https://challenges.cloudflare.com https://chat.test/w/",
  ]);
});

test("pictures come from our own site, and logos from the chat server", () => {
  expect(secure(page("")).headers.get("Content-Security-Policy")).toContain(
    "; img-src 'self' https://chat.test/logo/;",
  );
});

test("other answers keep their body, status and cookies", async () => {
  const response = secure(
    Response.json({ ok: true }, { status: 409, headers: { "Set-Cookie": "a=1", ETag: '"2"' } }),
  );
  expect(response.status).toBe(409);
  expect(response.headers.get("Set-Cookie")).toBe("a=1");
  expect(response.headers.get("ETag")).toBe('"2"');
  expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(await response.json()).toEqual({ ok: true });
});

test("the browser may talk to our own site, Supabase and the list of stolen passwords only", () => {
  expect(secure(page("")).headers.get("Content-Security-Policy")).toContain(
    "connect-src 'self' https://db.test https://api.pwnedpasswords.com;",
  );
});

test("a closed page tells Google to leave it out, an open one doesn't", () => {
  const tag = (open: boolean) =>
    secureFor(page(""), "https://db.test", "https://chat.test", open).headers.get("X-Robots-Tag");
  expect(tag(false)).toBe("noindex");
  expect(tag(true)).toBeNull();
});

test("Google may show only the pages in our list, only on production, and only after a yes", () => {
  const open = { APP_ENV: "prod", OPEN_TO_GOOGLE: "yes" };
  const at = (path: string, env: Parameters<typeof isOpenToGoogle>[1] = open) =>
    isOpenToGoogle(`https://app.test${path}`, env);

  for (const path of ["/", "/pricing", "/help", "/privacy", "/terms", "/bot", "/?from=whatsapp"]) {
    expect(at(path), path).toBe(true);
    expect(at(path, { APP_ENV: "prod" }), path).toBe(false);
    expect(at(path, { APP_ENV: "prod", OPEN_TO_GOOGLE: "no" }), path).toBe(false);
    expect(at(path, { APP_ENV: "dev", OPEN_TO_GOOGLE: "yes" }), path).toBe(false);
    expect(at(path, { OPEN_TO_GOOGLE: "yes" }), path).toBe(false);
  }
  for (const path of [
    "/app",
    "/app/chats",
    "/signin",
    "/signup",
    "/auth/callback",
    "/api/bots",
    "/no-such-page",
    "/help/x",
    "/constructor",
    "/pricing?_rsc=1a2b3",
  ]) {
    expect(at(path), path).toBe(false);
  }
});
