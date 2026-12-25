/** A piece of a page, small enough to search and to show the AI. */
export type Chunk = { heading: string | null; content: string; tokenCount: number };

/** Raise it when the cutting, page-text.ts or page-check.ts changes, so "Learn again" reads every page again. */
export const chunkVersion = 4;

const maxTokens = 500;
const minTokens = 300;
/** A table row is never cut, unless it is longer than this: then it isn't really a table. */
const maxRowTokens = 2000;

/** What we send to be turned into numbers: the heading says what the piece is about. */
export function textToEmbed(chunk: Chunk): string {
  return chunk.heading ? `${chunk.heading}\n${chunk.content}` : chunk.content;
}

/**
 * About how many tokens one letter costs. A guess on the high side: 4 English letters are one
 * token, but digits and signs cost more, and Hindi and Tamil letters about half a token each.
 */
function cost(code: number): number {
  if (code > 0x24f) return 0.5;
  return (code >= 0x61 && code <= 0x7a) || (code >= 0x41 && code <= 0x5a) || code === 0x20
    ? 0.25
    : 0.4;
}

export function countTokens(text: string): number {
  let tokens = 0;
  for (let i = 0; i < text.length; i++) tokens += cost(text.charCodeAt(i));
  return Math.ceil(tokens);
}

const isSpace = (letter: string) => letter === " " || letter === "\t" || letter === "\u00a0";
const isDigit = (letter: string) => letter >= "0" && letter <= "9";

/** Is a cut before `at` fine? Not inside "₹ 1,299", "Rs. 499" or "5 days". */
function goodSpace(text: string, at: number): boolean {
  if (!isSpace(text.charAt(at - 1))) return false;
  const before = text.charAt(at - 2);
  const after = text.charAt(at);
  return !isDigit(after) && before !== "₹" && !(isDigit(before) && /\p{L}/u.test(after));
}

/** Never in the middle of a number, of a letter with its vowel sign, or of an emoji. */
function goodLetter(text: string, at: number): boolean {
  const after = text.charAt(at);
  if (/\p{M}|\u200c|\u200d|[\udc00-\udfff]/u.test(after)) return false;
  return !(/[\d.,₹]/.test(text.charAt(at - 1)) && /[\d.,]/.test(after));
}

/** Cuts a paragraph that is too long: after a sentence, else after a word, else after a letter. */
function cutLongLine(line: string): string[] {
  const parts: string[] = [];
  let start = 0;
  while (start < line.length) {
    let end = start;
    let middle = start;
    for (let tokens = 0; end < line.length; end++) {
      tokens += cost(line.charCodeAt(end));
      if (tokens > maxTokens - 1) break; // one is for the line break
      if (tokens <= minTokens) middle = end;
    }
    if (end < line.length) {
      let sentence = 0;
      let word = 0;
      let letter = 0;
      for (let at = end; at > middle && !sentence; at--) {
        if (!letter && goodLetter(line, at)) letter = at;
        if (goodSpace(line, at)) {
          word ||= at;
          if (/[.!?।]/.test(line.charAt(at - 2))) sentence = at;
        }
      }
      end = sentence || word || letter || end;
    }
    parts.push(line.slice(start, end).trim());
    start = end;
  }
  return parts.filter(Boolean);
}

type Line = { text: string; tokens: number };
/** "page" is the page's main heading, kept with every piece below it. "own" is the section's. */
type Section = { page: string; own: string; title: Line; lines: Line[] };

const line = (text: string): Line => ({ text, tokens: countTokens(text) + 1 }); // and the line break
const total = (lines: Line[]) => lines.reduce((sum, { tokens }) => sum + tokens, 0);

function splitAtHeadings(markdown: string): Section[] {
  let page = "";
  const none = { text: "", tokens: 0 };
  let section: Section = { page, own: "", title: none, lines: [] };
  const sections = [section];
  for (const raw of markdown.split("\n")) {
    const text = raw.trim();
    if (!text) continue;
    const [, marks, own] = (text.startsWith("#") && /^(#{1,6})\s+(\S.{0,199})$/.exec(text)) || [];
    if (own) {
      if (marks === "#") page = own;
      section = { page, own: own === page ? "" : own, title: line(text), lines: [] };
      sections.push(section);
      continue;
    }
    const whole = line(text);
    if (whole.tokens <= (text.startsWith("|") ? maxRowTokens : maxTokens))
      section.lines.push(whole);
    else for (const part of cutLongLine(text)) section.lines.push(line(part));
  }
  return sections.filter(({ title, lines }) => title.text || lines.length > 0);
}

/** Cuts a page's text into pieces of about 300 to 500 tokens. A short page is one short piece. */
export function chunkText(markdown: string): Chunk[] {
  const chunks: Chunk[] = [];
  let first: Section | undefined; // the section this piece starts in
  let shared = false; // does it hold other sections too?
  let lines: Line[] = [];
  let tokens = 0;

  function close() {
    if (first && lines.length > 0) {
      // One section: its name is in the heading. More: each name stands above its own text.
      const names = shared ? [first.page] : [first.page, first.own];
      if (shared && first.own) lines.unshift(first.title);
      chunks.push({
        heading: names.filter(Boolean).join(" > ") || null,
        content: lines.map(({ text }) => text).join("\n"),
        tokenCount: total(lines),
      });
    }
    first = undefined;
    shared = false;
    lines = [];
    tokens = 0;
  }
  function add(...more: Line[]) {
    lines.push(...more);
    tokens += total(more);
  }

  const sections = splitAtHeadings(markdown);
  for (const section of sections) {
    // Small sections share a piece; one that doesn't fit starts its own.
    if (tokens + section.title.tokens + total(section.lines) > maxTokens) close();
    if (first) {
      shared = true;
      add(section.title);
    } else {
      first = section;
      tokens = section.title.tokens;
    }

    let tableTop: Line[] = [];
    section.lines.forEach((next, i) => {
      if (!next.text.startsWith("|")) tableTop = [];
      if (tokens + next.tokens > maxTokens && lines.length > 0) {
        close();
        first = section;
        tokens = section.title.tokens;
        // A row means little without the names of its columns.
        if (total(tableTop) < 100) add(...tableTop);
      }
      add(next);
      if (/^\|[\s|:-]+$/.test(next.text)) tableTop = section.lines.slice(Math.max(0, i - 1), i + 1);
    });
  }
  close();

  // A page with nothing but a heading still says something.
  const only = sections.find((section) => section.page || section.own);
  if (chunks.length === 0 && only) {
    const text = only.own || only.page;
    chunks.push({ heading: null, content: text, tokenCount: countTokens(text) });
  }
  return chunks;
}
