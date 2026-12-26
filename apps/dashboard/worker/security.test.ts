import { expect, test } from "vitest";
import { askForFullPage, secure as secureFor } from "./security";

const secure = (response: Response) => secureFor(response, "https://db.test/", "https://chat.test");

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
