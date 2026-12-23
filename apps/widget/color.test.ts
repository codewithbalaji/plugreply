import { defaultLook } from "@plugreply/shared/schemas/bot-settings";
import { expect, test } from "vitest";
import { readyColor, safeColor, textOn } from "./color";

const light = (color: string) => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const value = Number.parseInt(color.slice(i, i + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

test("the text can be read on every colour", () => {
  for (let i = 0; i < 0x1000000; i += 4099) {
    const color = `#${i.toString(16).padStart(6, "0")}`;
    const [low = 0, high = 0] = [light(color), light(textOn(color))].sort((a, b) => a - b);
    expect((high + 0.05) / (low + 0.05), color).toBeGreaterThanOrEqual(4.5);
  }
  expect([textOn("#0F766E"), textOn("#FFE600")]).toEqual(["#FFFFFF", "#000000"]);
});

test.each([undefined, 5, "red", "#fff", "#0F766E;color:red", "url(https://evil.example)"])(
  "%s isn't a colour",
  (value) => {
    expect(safeColor(value)).toBe(readyColor);
  },
);

test("the ready-made colour is the same as the bot's", () => {
  expect(readyColor).toBe(defaultLook.color);
});
