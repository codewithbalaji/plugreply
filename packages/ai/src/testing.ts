import type { NotesAi } from "./find-notes";
import type { AnswerAi, LearnAi } from "./index";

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

const wordsIn = (text: string) =>
  new Set(text.toLowerCase().match(/[\p{L}\p{M}\p{N}]{3,}/gu) ?? []);

/** The line of the business information that shares most words with the question, or NO_ANSWER. */
function answerFrom(message: string): string {
  // The two blocks of packages/shared/src/prompt.ts.
  const inside = (name: string) => message.split(`<${name}>\n`)[1]?.split(`\n</${name}>`)[0] ?? "";
  const block = inside("business_info");
  const question = inside("visitor_question");
  const asked = wordsIn(question);
  let best = "NO_ANSWER";
  let most = 0;
  for (const line of block.split("\n")) {
    if (line.startsWith("Page: ")) continue;
    const shared = [...wordsIn(line)].filter((word) => asked.has(word)).length;
    if (shared > most) [best, most] = [line, shared];
  }
  return best;
}

const inEnglish: Record<string, string> = {
  kitna: "how much",
  paisa: "price",
  lamba: "long",
  kab: "when",
  dukaan: "shop",
  wapas: "return",
};

/** The visitor's last message with a few Hindi words in English, or "none" without a word. */
function englishFrom(message: string): string {
  // The block of packages/shared/src/search-again.ts.
  const text = message.split("<visitor_text>\n")[1]?.split("\n</visitor_text>")[0] ?? "";
  const words =
    text
      .split("\n")
      .at(-1)
      ?.toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return words.map((word) => inEnglish[word] ?? word).join(" ") || "none";
}

/**
 * Workers AI for tests: free, and the same answer every time. A file that isn't HTML is read as
 * text. An answer is one line of the business information, in pieces of 7 letters. A note is every
 * sentence with the word "chatbot".
 */
export function fakeAi(): LearnAi & AnswerAi & NotesAi {
  return {
    embed: async (texts) => texts.map(embedOne),
    async toMarkdown({ type, bytes, only }) {
      const text = new TextDecoder().decode(bytes);
      if (!type.includes("html")) return text;
      return htmlToMarkdown(only ? topAndBottom(text) : text);
    },
    async generateAnswer({ messages }) {
      const last = messages.at(-1)?.content ?? "";
      const text = last.includes("<visitor_text>") ? englishFrom(last) : answerFrom(last);
      const letters = messages.reduce((sum, { content }) => sum + content.length, 0);
      async function* pieces() {
        for (let at = 0; at < text.length; at += 7) yield text.slice(at, at + 7);
      }
      const usage = { tokensIn: Math.ceil(letters / 4), tokensOut: Math.ceil(text.length / 4) };
      return { text: pieces(), usage, stop() {} };
    },
    async findNotes({ messages }) {
      // The "[1] ..." lines of packages/shared/src/page-check.ts.
      const lines = messages.at(-1)?.content.matchAll(/^\[(\d+)\] (.*)$/gm) ?? [];
      const found = [...lines].filter(([, , text = ""]) => /chatbot/i.test(text));
      const reply = found.map(([, number]) => number).join(", ") || "none";
      const letters = messages.reduce((sum, { content }) => sum + content.length, 0);
      return { reply, usage: { tokensIn: Math.ceil(letters / 4), tokensOut: found.length || 1 } };
    },
  };
}
