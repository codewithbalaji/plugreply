import { expect, test } from "vitest";
import { websiteHost } from "./website";

test.each([
  ["priyasarees.in", "priyasarees.in"],
  ["  https://WWW.PriyaSarees.in/collections/silk?x=1#top ", "www.priyasarees.in"],
  ["http://shop.priyasarees.co.in", "shop.priyasarees.co.in"],
  ["புடவை.இந்தியா", "xn--mlcv8a7bwb.xn--xkc2dl3a5ee0h"],
])("%s is a website", (typed, host) => {
  expect(websiteHost(typed)).toBe(host);
});

test.each([
  "",
  "my shop",
  "priyasarees",
  "www.priyasarees",
  "https://www.priyasarees/shop",
  "priya@gmail.com",
  "localhost",
  "http://localhost:3000",
  "printer.local",
  "192.168.1.1",
  "http://2130706433",
  "http://[::1]",
  "https://priyasarees.in:8080",
  "ftp://priyasarees.in",
  "javascript:alert(1)",
  "javascript://priyasarees.in/%0aalert(1)",
])("%s is not", (typed) => {
  expect(websiteHost(typed)).toBeUndefined();
});
