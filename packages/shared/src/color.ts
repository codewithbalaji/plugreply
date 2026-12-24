/** The same as defaultLook.color. Importing that one would bring zod along. */
export const readyColor = "#0F766E";

export const safeColor = (color: unknown): string =>
  typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color) ? color : readyColor;

/** Whatever isn't known, like a look from before we asked, is like the visitor's phone. */
export const safeTheme = (theme: unknown): "auto" | "light" | "dark" =>
  theme === "light" || theme === "dark" ? theme : "auto";

/** The designs an owner can choose, in the order they stand on the screen. */
export const chatDesigns = ["classic", "clean", "friendly", "bold"] as const;
export type ChatDesign = (typeof chatDesigns)[number];

/** Whatever isn't known, like a look from before there were four, is Classic. */
export const safeDesign = (design: unknown): ChatDesign =>
  chatDesigns.find((known) => known === design) ?? "classic";

/** White or black, whichever can be read on this #rrggbb: at least 4.5:1. Where white fails, black never does. */
export function textOn(color: string): "#FFFFFF" | "#000000" {
  const part = (start: number) => {
    const value = Number.parseInt(color.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const light = 0.2126 * part(1) + 0.7152 * part(3) + 0.0722 * part(5);
  return 1.05 / (light + 0.05) >= 4.5 ? "#FFFFFF" : "#000000";
}

/** The first so many letters, counted as zod and the database do. Never half an emoji, as slice would leave. */
export const cut = (text: string, max: number): string => Array.from(text).slice(0, max).join("");
