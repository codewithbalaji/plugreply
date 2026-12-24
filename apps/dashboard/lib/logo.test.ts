import { limits } from "@plugreply/shared/limits";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { smallLogo } from "./logo";

const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];
const jpeg = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0];
const webp = [...new TextEncoder().encode("RIFF1234WEBP")];
const file = (bytes: number[], name = "logo.png", type = "image/png") =>
  new File([new Uint8Array(bytes)], name, { type });

// jsdom opens and draws nothing.
const open = vi.fn();
const close = vi.fn();
const draw = vi.fn();
const picture = (width: number, height: number) => ({ width, height, close });
beforeEach(() => {
  open.mockReset().mockResolvedValue(picture(512, 256));
  close.mockReset();
  draw.mockReset();
  vi.stubGlobal("createImageBitmap", open);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage: draw,
  } as never);
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,AAAA");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test.each([
  ["PNG", png],
  ["JPEG", jpeg],
  ["WebP", webp],
])(
  "a %s becomes a small PNG, whatever it is called, and its memory is freed",
  async (_kind, bytes) => {
    expect(await smallLogo(file(bytes, "logo.txt", ""))).toEqual({ png: "AAAA" });
    expect(close).toHaveBeenCalledOnce();
  },
);

test.each([
  ["wide", 512, 256, [0, 32, 128, 64]],
  ["high", 512, 1024, [32, 0, 64, 128]],
  ["square and small", 16, 16, [0, 0, 128, 128]],
  ["a line", 4000, 1, [0, 63.5, 128, 1]],
])("a %s picture is whole and in the middle", async (_what, width, height, place) => {
  open.mockResolvedValue(picture(width, height));
  await smallLogo(file(png));
  expect(draw.mock.calls[0]?.slice(1)).toEqual(place);
});

test("a browser that can't open it small opens it whole", async () => {
  open.mockRejectedValueOnce(new TypeError("no options")).mockResolvedValueOnce(picture(99, 99));
  const picked = file(jpeg);
  expect(await smallLogo(picked)).toEqual({ png: "AAAA" });
  expect(open.mock.calls).toEqual([
    [picked, { resizeWidth: 512, resizeQuality: "high" }],
    [picked],
  ]);
});

test.each([
  ["an SVG called .png", [...new TextEncoder().encode("<svg onload='alert(1)'/>")]],
  ["an iPhone's own format", [0, 0, 0, 24, ...new TextEncoder().encode("ftypheic")]],
  ["a GIF", [...new TextEncoder().encode("GIF89a000000")]],
  ["other RIFF files", [...new TextEncoder().encode("RIFF1234WAVE")]],
  ["nothing", []],
])("%s is refused before it is opened", async (_what, bytes) => {
  expect((await smallLogo(file(bytes))).error).toMatch(/Choose a PNG, JPEG or WebP/);
  expect(open).not.toHaveBeenCalled();
});

test("a file over 10 MB isn't even read", async () => {
  const big = file(png);
  Object.defineProperty(big, "size", { value: limits.logoFileBytes + 1 });
  const read = vi.spyOn(big, "slice");
  expect((await smallLogo(big)).error).toMatch(/too big.*10 MB/);
  expect(read).not.toHaveBeenCalled();
});

test("whatever fails in the browser ends in plain words", async () => {
  const broken = [
    () => open.mockRejectedValue(new DOMException("cut off", "InvalidStateError")),
    () => vi.stubGlobal("createImageBitmap", undefined), // an old iPhone
    () => vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null),
    () => vi.mocked(HTMLCanvasElement.prototype.toDataURL).mockReturnValue("data:,"),
  ];
  for (const breaks of broken) {
    breaks();
    expect((await smallLogo(file(png))).error).toMatch(/couldn't open this picture/);
  }
  const gone = file(png);
  vi.spyOn(gone, "slice").mockImplementation(() => {
    throw new DOMException("gone", "NotReadableError");
  });
  expect((await smallLogo(gone)).error).toMatch(/couldn't open this picture/);
});
