import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { compile } from "@tailwindcss/node";
import { expect, test } from "vitest";

// The design system's Tailwind 3 config is the list of names our Tailwind 4 theme must support.
const { theme } = createRequire(import.meta.url)("../../../design/system/tailwind.config.js");
const { colors, spacing, borderRadius, boxShadow, fontFamily, fontSize, height } = theme.extend;

const prefixes = {
  bg: colors,
  p: spacing,
  rounded: borderRadius,
  shadow: boxShadow,
  font: fontFamily,
  text: fontSize,
  h: height,
};
const classes = Object.entries(prefixes).flatMap(([prefix, names]) =>
  Object.keys(names).map((name) => `${prefix}-${name}`),
);

async function css(candidates: string[]) {
  const source = readFileSync(new URL("./theme.css", import.meta.url), "utf8");
  const compiler = await compile(source, { base: import.meta.dirname, onDependency: () => {} });
  return compiler.build(candidates);
}

test.each(classes)("%s has a style", async (name) => {
  expect(await css([name])).toContain(`.${name} {`);
});

test("values match the design system", async () => {
  const out = await css(["bg-action", "rounded-md", "shadow-focus", "h-control-md", "text-h1"]);
  expect(out).toContain("background-color: var(--action)");
  expect(out).toContain("border-radius: var(--radius-md)");
  expect(out).toContain("var(--focus-ring)");
  expect(out).toContain("height: var(--control-md)");
  expect(out).toMatch(/font-size: 28px;\s+line-height: [^;]*36px[^;]*;\s+font-weight: [^;]*800/);
});

test("Tailwind's own colours are switched off", async () => {
  expect(await css(["bg-red-500"])).not.toContain(".bg-red-500");
});
