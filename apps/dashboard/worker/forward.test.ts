import { expect, test } from "vitest";
import { forward } from "./forward";

const main = "https://main.test";
const lead = (url: string, init?: RequestInit) => forward(new Request(url, init), main);
const to = (url: string, init?: RequestInit) => lead(url, init)?.headers.get("Location");

test("a page at another address leads to the same page at the main one, for now", () => {
  const response = lead("https://old.test/signin?next=%2Fapp&a=1");
  expect(response?.status).toBe(302);
  expect(response?.headers.get("Cache-Control")).toBe("no-store");
  expect(response?.headers.get("Location")).toBe("https://main.test/signin?next=%2Fapp&a=1");
  expect(to("https://www.old.test/", { method: "HEAD" })).toBe("https://main.test/");
  expect(to("http://old.test/apiary")).toBe("https://main.test/apiary");
});

test("the main address never leads to itself", () => {
  for (const url of ["https://main.test/", "http://main.test/signin?a=1", "https://MAIN.test/x"]) {
    expect(lead(url)).toBeUndefined();
  }
  // Written in another way, it leads to the plain form once, and that one stays.
  for (const url of ["https://main.test:8443/x", "https://main.test./x"]) {
    expect(to(url)).toBe("https://main.test/x");
  }
});

test("a message from Dodo, and everything else that changes something, stays where it came", () => {
  expect(
    lead("https://old.test/api/webhooks/dodo", { method: "POST", body: "{}" }),
  ).toBeUndefined();
  for (const method of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
    expect(lead("https://old.test/signin", { method })).toBeUndefined();
  }
  expect(lead("https://old.test/api/bots")).toBeUndefined();
});

test("nobody can make it lead to a strange website", () => {
  for (const path of [
    "//evil.com",
    "/\\evil.com",
    "/%2F%2Fevil.com",
    "/@evil.com",
    "/.evil.com",
    "/?to=https://evil.com",
    "/https://evil.com",
    "/%0d%0aLocation:%20https://evil.com",
  ]) {
    const response = lead(`https://old.test${path}`);
    const location = response?.headers.get("Location") ?? "";
    expect(location.startsWith("https://main.test/")).toBe(true);
    expect(new URL(location).host).toBe("main.test");
  }
});
