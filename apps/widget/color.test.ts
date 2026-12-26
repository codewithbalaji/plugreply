import { readFileSync } from "node:fs";
import {
  chatDesigns,
  cut,
  readyColor,
  safeColor,
  safeDesign,
  safeTheme,
  textOn,
} from "@bellreply/shared/color";
import { defaultLook, lookColors } from "@bellreply/shared/schemas/bot-settings";
import { describe, expect, test } from "vitest";
import { style } from "./loader/style";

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

/** The rules of a style sheet, each selector by itself. */
function rulesOf(css: string) {
  const blocks = css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g);
  return [...blocks].flatMap(([, selectors = "", body = ""]) => {
    const values = body.split(";").flatMap((line): [string, string][] => {
      const at = line.indexOf(":");
      return at < 0 ? [] : [[line.slice(0, at).trim(), line.slice(at + 1).trim()]];
    });
    return selectors.split(",").map((selector) => ({ selector: selector.trim(), values }));
  });
}
type Rules = ReturnType<typeof rulesOf>;
/** What the last of these rules says about one of these names. */
const last = (rules: Rules, selector: string, ...names: string[]) =>
  rules
    .filter((rule) => rule.selector === selector)
    .flatMap(({ values }) => values.filter(([name]) => names.includes(name)))
    .at(-1)?.[1];

const file = (path: string) => rulesOf(readFileSync(`${import.meta.dirname}/${path}`, "utf8"));
const windowRules = file("window/window.css");
const tokens = file("../../design/system/tokens.css");
const buttonRules = rulesOf(style);

/** The worst contrast of two values like var(--ink), over every colour of an owner when one of them needs it. */
function worst(one: string, other: string, token: (name: string) => string | undefined) {
  const owner = `${one}${other}`.match(/--(on-)?bot|--back|--text/) ? colors : [readyColor];
  return Math.min(
    ...owner.map((color) => {
      const real = (value: string) => {
        const name = /var\((--[a-z-]+)\)/.exec(value)?.[1] ?? value;
        if (name === "--bot" || name === "--back") return color;
        if (name === "--on-bot" || name === "--text") return textOn(color);
        const hex = token(name);
        if (!hex) throw new Error(`What is ${value}?`);
        return hex.length === 4 ? hex.replace(/[0-9a-f]/gi, "$&$&") : hex;
      };
      return contrast(real(one), real(other));
    }),
  );
}

/** Each text and icon of the window, then what is around it, from the inside to the outside. */
const texts = [
  ["h1", "header", "main"],
  [".status", "header", "main"],
  [".close", "header", "main"],
  [".mark", "header", "main"],
  [".welcome", ".bot", ".log", "main"],
  [".bot", ".log", "main"],
  ["a", ".bot", ".log", "main"],
  [".visitor", ".log", "main"],
  [".log > time", ".log", "main"],
  [".sources", ".log", "main"],
  ["a", ".sources", ".log", "main"],
  [".pill", ".log", "main"],
  [".pill.whatsapp", ".pill", ".log", "main"],
  [".problem", ".log", "main"],
  [".lead", ".log", "main"],
  [".wrong", ".lead", ".log", "main"],
  [".hint", ".lead", ".log", "main"],
  [".consent", ".lead", ".log", "main"],
  [".lead input", ".lead", ".log", "main"],
  [".pill", ".lead", ".log", "main"],
  [".pill.go", ".pill", ".lead", ".log", "main"],
  ["textarea", "form", "main"],
  ["textarea::placeholder", "textarea", "form", "main"],
  [".send", "form", "main"],
  [".send:disabled", ".send", "form", "main"],
  [".count", "main"],
  [".count.over", ".count", "main"],
  ["footer", "main"],
];

describe.each(chatDesigns)("%s, with every colour", (design) => {
  /** What the design says about a part, or else what all of them have. */
  const value = (part: string, ...names: string[]) =>
    last(windowRules, `[data-design="${design}"] ${part}`, ...names) ??
    last(windowRules, part, ...names);
  const first = (parts: string[], ...names: string[]) =>
    parts
      .map((part) => value(part, ...names))
      .find((found) => found && !["none", "inherit"].includes(found)) ?? "";
  const back = (parts: string[]) => first(parts, "background");

  test.each(["light", "dark"])("in %s all text can be read, and controls can be found", (theme) => {
    const token = (name: string) => last(tokens, `[data-theme="${theme}"]`, name);
    for (const parts of texts) {
      const [text = "", ...around] = parts;
      for (const part of parts) {
        // The whole selector, or all of it after the design: "textarea" isn't "a".
        const isThere = windowRules.some(
          ({ selector }) => selector.replace(/^\[data-design="\w+"\] /, "") === part,
        );
        expect(isThere, part).toBe(true);
      }
      expect(value(text, "opacity") ?? "1", text).toBe("1");
      const seen = worst(first(parts, "color"), back(parts), token);
      expect(seen, `${text} on ${around}`).toBeGreaterThanOrEqual(4.5);
    }
    const form = ["form", "main"];
    const controls: [string, string, string][] = [
      ["the box's edge", first(["textarea"], "border", "border-color"), back(form)],
      ["the ring in the header", first([".close:focus-visible"], "box-shadow"), back(["header"])],
    ];
    // Of the form for a name and phone. A box that is wrong has a red edge, on both of its sides.
    const card = back([".lead"]);
    for (const box of [".lead input", '.lead input[aria-invalid="true"]']) {
      const edge = first([box], "border", "border-color");
      controls.push(
        [`the edge of ${box}`, edge, card],
        [`${box} inside`, edge, back([".lead input"])],
      );
    }
    const own = last(windowRules, "[data-design] .pill.go", "border-color") ?? "";
    controls.push(["the edge of Send my details", own, card]);
    // There the owner's colour lies on the paper, and can be nearly the same.
    if (design === "clean" || design === "bold") {
      const edge = first([".send"], "border", "border-color");
      controls.push(["the edge of Send", edge, back(form)]);
    }
    for (const [what, one, other] of controls) {
      expect(worst(one, other, token), what).toBeGreaterThanOrEqual(3);
    }
  });

  test.each(["light", "dark"])("in %s the button on a website can be found", (theme) => {
    const host = theme === "dark" ? ":host([data-chat-theme=dark])" : ":host";
    const token = (name: string) => last(buttonRules, host, name);
    for (const [ours, theirs] of [
      ["--pr-paper", "--surface"],
      ["--pr-ink", "--ink"],
      ["--pr-line", "--border"],
      ["--pr-strong", "--border-strong"],
    ] as const) {
      const [short = "", long] = [token(ours), last(tokens, `[data-theme="${theme}"]`, theirs)];
      expect(short.length === 4 ? short.replace(/[0-9a-f]/g, "$&$&") : short).toBe(
        long?.toLowerCase(),
      );
    }
    const own = (name: string) =>
      last(buttonRules, `:host([data-chat-design=${design}]) button`, name) ??
      last(buttonRules, "button", name) ??
      "";
    // The icon and the words, and the ring of the keyboard, which has their colour.
    expect(worst(own("color"), own("background"), token)).toBeGreaterThanOrEqual(4.5);
    expect(last(buttonRules, "button:focus-visible", "outline")).toBe("3px solid currentColor");
    // Its edge, where the button has the colour of the paper or a line of its own.
    if (design === "clean") {
      expect(worst(own("box-shadow"), own("background"), token)).toBeGreaterThanOrEqual(3);
    }
    if (design === "bold") {
      // One dark line and one light: one of them can be seen on every website.
      expect(worst(own("border"), own("box-shadow"), token)).toBeGreaterThanOrEqual(3);
    }
  });
});

test.each([undefined, null, 4, "", "Bold", "bold;", ["bold"], {}])(
  "the design %j is Classic",
  (design) => {
    expect(safeDesign(design)).toBe("classic");
  },
);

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
