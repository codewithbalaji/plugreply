import { expect, test } from "vitest";
import { chunkText, textToEmbed } from "./chunks";

const english = "We send every parcel within two working days, and you can follow it by phone. ";
const hindi = "हम हर पार्सल दो दिन में भेजते हैं और आप उसे फ़ोन पर देख सकते हैं। ";
const tamil = "ஒவ்வொரு பார்சலையும் இரண்டு நாட்களில் அனுப்புகிறோம், நீங்கள் கைபேசியில் பார்க்கலாம். ";

test.each([
  ["English", english],
  ["Hindi", hindi],
  ["Tamil", tamil],
])("a long %s page is cut at headings into pieces of the right size", (_name, sentence) => {
  const part = (name: string) => `## ${name}\n\n${`${sentence.repeat(3).trim()}\n\n`.repeat(4)}`;
  const names = ["One", "Two", "Three", "Four", "Five", "Six"];
  const chunks = chunkText(`# Delivery\n\n${names.map(part).join("")}`);
  expect(chunks.length).toBeGreaterThan(1);
  for (const chunk of chunks) {
    expect(chunk.tokenCount).toBeLessThanOrEqual(500);
    expect(chunk.heading).toMatch(/^Delivery/);
  }
  for (const chunk of chunks.slice(0, -1)) expect(chunk.tokenCount).toBeGreaterThan(200);
  const all = chunks.map((chunk) => chunk.content).join("");
  expect(all.split(sentence.trim()).length - 1).toBe(names.length * 12); // nothing lost or doubled
});

test.each([
  ["English", english],
  ["Hindi", hindi],
  ["Tamil", tamil],
])("one very long %s paragraph is cut after a sentence", (_name, sentence) => {
  const text = sentence.repeat(100).trim();
  const chunks = chunkText(text);
  expect(chunks.length).toBeGreaterThan(3);
  expect(chunks.map((chunk) => chunk.content).join(" ")).toBe(text);
  for (const chunk of chunks) {
    expect(chunk.tokenCount).toBeLessThanOrEqual(500);
    expect(chunk.content).toMatch(/[.।]$/);
  }
});

test("a very long paragraph without spaces is cut between letters, not before a vowel sign", () => {
  for (const text of [
    "a".repeat(9000),
    "நீங்கள்".repeat(900),
    "👍🏽".repeat(1500),
    `${"1".repeat(1249)}${"👍".repeat(900)}`,
  ]) {
    const chunks = chunkText(text);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks.map((chunk) => chunk.content).join("")).toBe(text);
    for (const chunk of chunks) {
      expect(chunk.tokenCount).toBeLessThanOrEqual(500);
      expect(chunk.content).not.toMatch(/^\p{M}|\p{Cs}/u); // \p{Cs} is half an emoji
    }
  }
});

test.each(["₹ 1,299", "Rs. 1,299", "₹1,299.00", "5 days"])("%s is never cut in half", (price) => {
  // Each length moves the cut by one letter.
  for (let i = 0; i < 40; i++) {
    const text = `${"x".repeat(i)} ${`silk ${price} and `.repeat(300)}`.trim();
    const chunks = chunkText(text);
    const whole = chunks.reduce((sum, { content }) => sum + content.split(price).length - 1, 0);
    expect(whole).toBe(300);
  }
});

test("a table is cut between rows, and each piece names the columns", () => {
  const rows = Array.from({ length: 80 }, (_, i) => `| Saree ${i} | ₹ ${i},299 | In stock today |`);
  const chunks = chunkText(
    ["# Prices", "| Name | Price | Stock |", "| --- | --- | --- |", ...rows].join("\n"),
  );
  expect(chunks.length).toBeGreaterThan(1);
  for (const { content, heading } of chunks) {
    expect(heading).toBe("Prices");
    expect(content).toMatch(/^\| Name \| Price \| Stock \|\n\| --- \| --- \| --- \|\n\| Saree/);
    for (const line of content.split("\n")) expect(line).toMatch(/^\|.*\|$/);
  }
  const kept = chunks.flatMap(({ content }) => content.split("\n").slice(2));
  expect(kept).toEqual(rows);
});

test("a short page is one short piece, with its small headings inside", () => {
  const [chunk, ...rest] = chunkText("# Returns\n\n7 days.\n\n## Broken items\n\nSend a video.");
  expect(rest).toEqual([]);
  expect(chunk).toMatchObject({
    heading: "Returns",
    content: "7 days.\n## Broken items\nSend a video.",
  });
  expect(chunk && textToEmbed(chunk)).toMatch(/^Returns\n7 days/);
});

test("sections that share a piece each keep their own heading", () => {
  const faq = "# Questions\n## Can I cancel?\nYes.\n## Do you sell gift cards?\nYes, from ₹ 500.";
  expect(chunkText(faq)).toMatchObject([{ heading: "Questions", content: faq.slice(12) }]);
  // Without a main heading, no name fits the whole piece.
  expect(chunkText(faq.slice(12))).toMatchObject([{ heading: null, content: faq.slice(12) }]);
});

test("a big section keeps the page's name and its own", () => {
  const chunks = chunkText(`# Returns\n\nHello.\n\n## Broken items\n\n${english.repeat(40)}`);
  expect(chunks.map((chunk) => chunk.heading)).toEqual([
    "Returns",
    ...chunks.slice(1).map(() => "Returns > Broken items"),
  ]);
});

test("an empty page gives nothing, and only a heading gives one piece", () => {
  expect(chunkText("")).toEqual([]);
  expect(chunkText(" \n\n\t\n")).toEqual([]);
  expect(chunkText("# Closed for Diwali")).toMatchObject([
    { heading: null, content: "Closed for Diwali" },
  ]);
});

test("a very big page is cut quickly", () => {
  for (const text of [
    english.repeat(15_000),
    "x".repeat(1_000_000),
    `| a ${"1 ".repeat(300_000)}`,
    "# a\n".repeat(250_000),
    `#${" ".repeat(500_000)}${"x".repeat(300)}`,
  ]) {
    const start = performance.now();
    const chunks = chunkText(text);
    // Far above what it needs, so a slow CI computer passes and a quadratic loop doesn't.
    expect(performance.now() - start).toBeLessThan(2000);
    expect(chunks.length).toBeGreaterThan(0);
  }
});
