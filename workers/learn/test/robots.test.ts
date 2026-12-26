import { expect, test } from "vitest";
import { readRobots } from "../src/robots";

const allows = (robots: string, path: string) =>
  readRobots(robots).allows(new URL(path, "https://priya.example.in"));

test("no rules means everything is open", () => {
  expect(allows("", "/a")).toBe(true);
  expect(allows("User-agent: *\nDisallow:", "/a")).toBe(true);
  expect(allows("Disallow: /", "/a")).toBe(true); // belongs to nobody
});

test("our own group is used instead of the one for everyone", () => {
  const robots = `User-agent: *
Disallow: /
User-agent: Googlebot
User-agent: BELLREPLYBOT/1.0
Disallow: /private # keep out

User-agent: BellReplyBot
Disallow: /also`;
  expect(allows(robots, "/a")).toBe(true);
  expect(allows(robots, "/private/x")).toBe(false);
  expect(allows(robots, "/also")).toBe(false); // two groups for us count as one
  expect(allows("User-agent: BellReplyBotX\nDisallow: /", "/a")).toBe(true);
});

test("rules that were written for our old name still count", () => {
  const old = "User-agent: *\nAllow: /\n\nUser-agent: PlugReplyBot\nDisallow: /private";
  expect(allows(old, "/private/x")).toBe(false);
  expect(allows(old, "/a")).toBe(true);
  // Both names: all their rules count, wherever they stand.
  const both = `${old}\n\nUser-agent: BellReplyBot\nDisallow: /also`;
  expect(allows(both, "/private/x")).toBe(false);
  expect(allows(both, "/also")).toBe(false);
  expect(allows("User-agent: BellReplyBot\nUser-agent: PLUGREPLYBOT/1.0\nDisallow: /", "/a")).toBe(
    false,
  );
});

test("the longest rule wins, and Allow wins a tie", () => {
  const robots =
    "User-agent: *\r\nDisallow: /shop\r\nAllow: /shop/open\r\nDisallow: /a\r\nAllow: /a";
  expect(allows(robots, "/shop/x")).toBe(false);
  expect(allows(robots, "/shop/open/x")).toBe(true);
  expect(allows(robots, "/a")).toBe(true);
});

test.each([
  ["/*.php", "/a/b.php?x=1", true],
  ["/*.php$", "/a/b.php?x=1", false],
  ["/*.php$", "/a.php/b.php", true],
  ["/fish$", "/fish", true],
  ["/fish$", "/fishes", false],
  ["/a*b*c", "/a-b-c-d", true],
  ["/a*b*c", "/a-c-b", false],
  ["/ab*ba$", "/aba", false],
  ["/*?q=", "/search?q=1", true],
  ["/%7epriya", "/~priya", true],
  ["/கடை", "/%E0%AE%95%E0%AE%9F%E0%AF%88/a", true],
  ["*", "/a", true],
])("the rule %s on %s", (rule, path, closed) => {
  expect(allows(`User-agent: *\nDisallow: ${rule}`, path)).toBe(!closed);
});

test("finds the sitemaps, wherever they are", () => {
  const robots =
    "Sitemap: https://x.in/a.xml\nUser-agent: *\nDisallow: /a\nsitemap:https://x.in/b.xml";
  expect(readRobots(robots).sitemaps).toEqual(["https://x.in/a.xml", "https://x.in/b.xml"]);
});

test("a file made to be slow isn't, and one that is too much closes the website", () => {
  const started = performance.now();
  const names = "User-agent: *\nUser-agent: x\n".repeat(3000);
  expect(allows(`${names}${"Disallow: /x\n".repeat(900)}`, "/a")).toBe(true);
  const stars = `Disallow: /${"*a".repeat(400)}$\n`;
  const { allows: slow } = readRobots(`User-agent: *\n${stars.repeat(60)}`);
  const address = new URL(`https://priya.example.in/${"a".repeat(900)}b`);
  for (let i = 0; i < 50; i++) expect(slow(address)).toBe(true);
  for (const rules of ["Disallow: /x\n".repeat(1500), `Disallow: /${"x".repeat(60_000)}`]) {
    expect(allows(`User-agent: *\n${rules}`, "/a")).toBe(false);
  }
  expect(allows(`${"# long\n".repeat(80_000)}`, "/a")).toBe(false);
  expect(performance.now() - started).toBeLessThan(1000);
});
