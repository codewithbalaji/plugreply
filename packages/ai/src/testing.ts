import type { LearnAi } from "./index";

const entities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  nbsp: " ",
  "#39": "'",
  "#8377": "₹",
};

/** Texts that share words get similar numbers. */
function embedOne(text: string): number[] {
  const vector = new Array<number>(1024).fill(0);
  for (const word of text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? ["empty"]) {
    let hash = 0;
    for (const letter of word) hash = (hash * 31 + (letter.codePointAt(0) ?? 0)) % 1_000_003;
    vector[hash % 1024] = (vector[hash % 1024] ?? 0) + 1;
  }
  const length = Math.hypot(...vector);
  return vector.map((n) => n / length);
}

/** Only the `<header>` and `<footer>` parts, the one selector we use. The hidden data always comes too. */
const topAndBottom = (html: string) =>
  (html.match(/<(header|footer)\b[\s\S]*?<\/\1>|<script[^>]*ld\+json[\s\S]*?<\/script>/gi) ?? [])
    .join("\n")
    .replace(/<(\/?)(?:header|footer)\b/gi, "<$1div");

/** Copies the shape of Cloudflare's answer: title first, no header or footer, product data last. */
function htmlToMarkdown(html: string): string {
  const title = /<title[^>]*>([^<]*)/i.exec(html)?.[1]?.trim();
  const data = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([^<]*)/gi)];
  const text = html
    .replace(/<!--[\s\S]*?-->|<(head|header|footer|script|style)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/\s+/g, " ")
    .replace(/<h([1-6])\b[^>]*>/gi, (_, level) => `\n\n${"#".repeat(Number(level))} `)
    .replace(/<li\b[^>]*>/gi, "\n- ")
    .replace(/<tr\b[^>]*>/gi, "\n| ")
    .replace(/<\/t[hd]>/gi, " | ")
    .replace(/<a\b[^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gi, "[$2]($1)")
    .replace(/<br\b[^>]*>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|ul|ol|table|section|main|nav)>/gi, "\n\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#?\w+);/g, (all, name) => entities[name] ?? all);
  return [
    title ? `---\ntitle: ${title}\n---\n` : "",
    text.replace(/[ \t]*\n[ \t]*/g, "\n").replace(/\n{3,}/g, "\n\n"),
    ...data.map((found) => `\n\`\`\`json\n${found[1]?.trim()}\n\`\`\`\n`),
  ]
    .join("\n")
    .trim();
}

/** Workers AI for tests: free, and the same answer every time. A file that isn't HTML is read as text. */
export function fakeAi(): LearnAi {
  return {
    embed: async (texts) => texts.map(embedOne),
    async toMarkdown({ type, bytes, only }) {
      const text = new TextDecoder().decode(bytes);
      if (!type.includes("html")) return text;
      return htmlToMarkdown(only ? topAndBottom(text) : text);
    },
  };
}
