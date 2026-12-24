import { readFileSync } from "node:fs";
import { cut, readyColor, safeColor, safeTheme, textOn } from "@plugreply/shared/color";
import { defaultLook, lookColors } from "@plugreply/shared/schemas/bot-settings";
import { expect, test } from "vitest";

const light = (color: string) => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const value = Number.parseInt(color.slice(i, i + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (one: string, other: string) => {
  const [low = 0, high = 0] = [light(one), light(other)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
};
/** About 4,000 colours from everywhere. */
const colors = Array.from(
  { length: 4094 },
  (_, i) => `#${(i * 4099).toString(16).padStart(6, "0")}`,
);

test("the text can be read on every colour", () => {
  for (const color of colors) {
    expect(contrast(color, textOn(color)), color).toBeGreaterThanOrEqual(4.5);
  }
  expect([textOn("#0F766E"), textOn("#FFE600")]).toEqual(["#FFFFFF", "#000000"]);
});

test("what stands on the header can be read on every colour: the name, the line and the mark", () => {
  const css = readFileSync(`${import.meta.dirname}/window/window.css`, "utf8");
  const value = (rule: string, name: string) => {
    const [, body] = css.split(`\n${rule} {\n`);
    if (body === undefined) throw new Error(`There is no ${rule} any more.`);
    return new RegExp(`^  ${name}: (.+);$`, "m").exec(body.split("}")[0] as string)?.[1];
  };
  const header = { back: value("header", "background"), text: value("header", "color") };
  expect(header).toEqual({ back: "var(--bot)", text: "var(--on-bot)" });
  // Each part has the header's colours, or two of its own. Never see-through.
  for (const part of ["header", ".mark", ".title", "h1", ".status", ".close"]) {
    expect(value(part, "opacity"), part).toBeUndefined();
    const own = value(part, "background");
    const back = !own || own === "none" ? header.back : own;
    const text = value(part, "color") ?? header.text;
    for (const color of colors) {
      const real = (name = "") => ({ "var(--bot)": color, "var(--on-bot)": textOn(color) })[name];
      expect(contrast(real(back) ?? "", real(text) ?? ""), part + color).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  }
});

test.each([undefined, null, 5, "black", "Dark", {}])("the theme %s is like the phone", (theme) => {
  expect(safeTheme(theme)).toBe("auto");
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

test("8 colours to choose from, each with its own name, and the text on it can be read", () => {
  expect(new Set(lookColors.map(({ name }) => name)).size).toBe(8);
  expect(new Set(lookColors.map(({ color }) => color)).size).toBe(8);
  expect(lookColors[0]?.color).toBe(defaultLook.color);
  for (const { name, color } of lookColors) {
    expect(color).toMatch(/^#[0-9A-F]{6}$/); // the screen compares them in capitals
    expect(contrast(color, textOn(color)), name).toBeGreaterThanOrEqual(4.5);
  }
});

test("cutting counts an emoji as one letter, and never leaves half of it", () => {
  expect(cut("😀".repeat(21), 20)).toBe("😀".repeat(20));
  expect(cut("வணக்கம்", 20)).toBe("வணக்கம்");
});
