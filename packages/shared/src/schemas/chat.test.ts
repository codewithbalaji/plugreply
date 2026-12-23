import { expect, test } from "vitest";
import { AppError, errorResponse } from "../errors";
import { messageRequest, sessionRequest } from "./chat";

const id = "7b1c6d1e-3f5a-4c7e-9d2b-1a2b3c4d5e6f";
const session = {
  publicKey: `pk_${"a1".repeat(18)}`,
  origin: "https://a.example",
  pageUrl: "https://a.example/shipping",
  visitorId: id,
  turnstileToken: "token",
};

test("the page's address loses what comes after ?, also when that is very long", () => {
  for (const more of ["", "?email=x@y.in", "#top", `?fbclid=${"x".repeat(5000)}#a?b`, "?a\nb"]) {
    const body = { ...session, pageUrl: session.pageUrl + more };
    expect(sessionRequest.parse(body).pageUrl).toBe(session.pageUrl);
  }
});

test("the page's address is cleaned of what the database refuses, also where it is cut", () => {
  const page = (pageUrl: string) => sessionRequest.parse({ ...session, pageUrl }).pageUrl;
  expect(page("https://a.example/a\u0000b\ud83dc")).toBe("https://a.example/a b c");
  const start = "https://a.example/".padEnd(1999, "x");
  expect(page(`${start}🙂`)).toBe(start);
});

test.each([
  ["a script as the page", { pageUrl: "javascript:alert(1)" }],
  ["a script as the website", { origin: "javascript:alert(1)" }],
  ["a page as the website", { origin: "https://a.example/shipping" }],
  ["a slash after the website", { origin: "https://a.example/" }],
  ["a name before the website", { origin: "https://a.example@evil.example" }],
  ["another kind of key", { publicKey: "pk_123" }],
  ["a visitor who isn't a random number", { visitorId: "priya@example.com" }],
  ["no human check", { turnstileToken: undefined }],
  ["something we don't know", { botId: id }],
])("a chat can't start with %s", (_name, change) => {
  expect(sessionRequest.safeParse({ ...session, ...change }).success).toBe(false);
});

test.each(["https://a.example", "http://localhost:3000", "https://www.a.example:8443"])(
  "a chat can start on %s",
  (origin) => {
    expect(sessionRequest.parse({ ...session, origin }).origin).toBe(origin);
  },
);

test("a try-out needs no human check, and a chat can go on", () => {
  const body = { ...session, turnstileToken: undefined, preview: true, conversationId: id };
  expect(sessionRequest.safeParse(body).success).toBe(true);
});

test("a question is cleaned of what the database refuses", () => {
  const text = " Do you\u0000 deliver?\n\ud83dமதுரை 🙂 ";
  expect(messageRequest.parse({ text, clientMessageId: id }).text).toBe(
    "Do you  deliver?\n மதுரை 🙂",
  );
});

test("a question has 1 to 500 letters", () => {
  const issues = (text: string) =>
    messageRequest.safeParse({ text, clientMessageId: id }).error?.issues.map((i) => i.code);
  expect(issues(` ${"x".repeat(500)} `)).toBeUndefined();
  expect(issues("x".repeat(501))).toEqual(["too_big"]);
  expect(issues(" \n ")).toEqual(["too_small"]);
});

test("too fast says for how long to wait", async () => {
  const response = errorResponse(new AppError("RATE_LIMITED", "Please wait.", undefined, 20));
  expect(response.status).toBe(429);
  expect(await response.json()).toEqual({
    error: { code: "RATE_LIMITED", message: "Please wait.", retryAfter: 20 },
  });
});
