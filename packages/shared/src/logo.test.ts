import { expect, test } from "vitest";
import { limits } from "./limits";
import { isLogoPng, safeLogo } from "./logo";
import { readLook } from "./schemas/bot-settings";

const bot = "0b0a3d0e-7a51-4b0e-9d4e-111111111111";
const file = "0b0a3d0e-7a51-4b0e-9d4e-222222222222";
const path = `/logo/${bot}/${file}.png`;

test("a logo's path is kept, by the window and in a saved look", () => {
  expect(safeLogo(path)).toBe(path);
  expect(readLook({ logoUrl: path }).logoUrl).toBe(path);
});

test.each([
  `https://evil.example${path}`,
  `//evil.example${path}`,
  path.slice(1),
  `/${path}`,
  `${path}?x=1`,
  `${path}#x`,
  `${path}\n`,
  ` ${path}`,
  path.toUpperCase(),
  path.replace(".png", ".svg"),
  path.replace(".png", ""),
  path.replace(".png", "xpng"),
  `/logo/${bot}/../${file}.png`,
  `/logo/../private-files/${file}.png`,
  `/logo/..%2Fprivate-files/${file}.png`,
  `/logo/${bot}%2F${file}.png`,
  `/logo/${bot}\\${file}.png`,
  `/private-files/${bot}/${file}.png`,
  `/logo/${bot}/${file}.png/${file}.png`,
  `/logo/${bot}/${"2".repeat(36)}.png`,
  `/logo/${bot.slice(1)}/${file}.png`,
  `/logo/${"a".repeat(100_000)}.png`,
  "javascript:alert(1)",
  "",
  null,
  undefined,
  7,
  [path],
  { toString: () => path },
])("%j is no logo", (wrong) => {
  expect(safeLogo(wrong)).toBeNull();
  expect(readLook({ logoUrl: wrong, color: "#112233" })).toMatchObject({
    logoUrl: null,
    color: "#112233",
  });
});

/** A real picture of one dot. */
const dot = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  ),
  (letter) => letter.charCodeAt(0),
);
const sized = (width: number, height: number) => {
  const png = dot.slice();
  new DataView(png.buffer).setUint32(16, width);
  new DataView(png.buffer).setUint32(20, height);
  return png;
};
/** The same picture, with nothing in the middle but room. */
const long = (length: number) => {
  const png = new Uint8Array(length);
  png.set(dot.subarray(0, 33));
  png.set(dot.subarray(-12), length - 12);
  return png;
};
const bytes = (text: string) => new TextEncoder().encode(text.padEnd(200));

test("a small PNG is a logo, up to the limits, also as a part of other memory", () => {
  expect(isLogoPng(dot)).toBe(true);
  expect(isLogoPng(sized(limits.logoPixels, limits.logoPixels))).toBe(true);
  expect(isLogoPng(long(limits.logoBytes))).toBe(true);
  const more = new Uint8Array(500);
  more.set(dot, 7);
  expect(isLogoPng(more.subarray(7, 7 + dot.length))).toBe(true);
});

test.each<[string, Uint8Array]>([
  ["nothing", new Uint8Array()],
  ["an SVG", bytes(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`)],
  ["HTML", bytes("<!doctype html><script>alert(1)</script>")],
  ["a JPEG", Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, ...dot.subarray(4))],
  ["a WebP", bytes("RIFF    WEBPVP8 ")],
  ["too wide", sized(limits.logoPixels + 1, 1)],
  ["too high", sized(1, limits.logoPixels + 1)],
  ["huge", sized(0xffffffff, 0xffffffff)],
  ["no size", sized(0, 1)],
  ["over the limit", long(limits.logoBytes + 1)],
  ["only the first bytes", dot.slice(0, 8)],
  ["only the head", dot.slice(0, 33)],
  ["cut off", dot.slice(0, -1)],
  ["with a page behind it", Uint8Array.of(...dot, ...bytes("<script>alert(1)</script>"))],
])("%s isn't a logo", (_what, wrong) => {
  expect(isLogoPng(wrong)).toBe(false);
});
