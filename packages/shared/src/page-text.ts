// "[text](address)", where the address may hold one pair of brackets.
const link = /\[([^[\]]*)\]\([^()]*(?:\([^()]*\)[^()]*)*\)/g;
// "[Call us](tel:+919000000001)": the number is what visitors ask for.
const contact = /\[([^[\]]*)\]\((?:tel|mailto):([^()?]*)[^()]*\)/gi;
// "[Chat](https://wa.me/919000000001)" too. Not "wa.me/message/...", which has no number.
const whatsApp =
  /\[([^[\]]*)\]\(https?:\/\/(?:wa\.me\/|(?:api|web)\.whatsapp\.com\/send\/?\?phone=)\+?(\d{8,15})[^()]*\)/gi;
const picture = new RegExp(`!${link.source}`, "g");

// A service or a product can be a link too, so only links that are never one of those are a menu.
const menuWords = new Set(
  "home,menu,shop,search,cart,view cart,bag,checkout,wishlist,account,my account,login,log in,logout,log out,sign in,sign up,register,about,about us,contact,contact us,blog,faq,faqs,sitemap,privacy policy,terms of service,terms and conditions,skip to content,quick view,quick shop,add to cart,buy now,view all,see all,view more,read more,learn more,next,previous,facebook,instagram,youtube,twitter,pinterest,linkedin".split(
    ",",
  ),
);

/** Nothing but links to places every website has. When unsure, the line stays. */
function isMenu(line: string): boolean {
  if (!line.includes("](") || /^[#|]/.test(line)) return false;
  let hasName = false;
  const rest = line.replace(link, (_, text: string) => {
    const name = text
      .toLowerCase()
      .replace(/[^\p{L}\p{N} ]/gu, "")
      .trim();
    if (name && !menuWords.has(name)) hasName = true;
    return "";
  });
  return !hasName && !/[\p{L}\p{N}₹$€£]/u.test(rest);
}

function plain(line: string): string {
  if (!/[\\*_[\t\u00a0]| {2}/.test(line)) return line; // most lines, and reading a page has to be quick
  return line
    .replace(link, "$1")
    .replace(/\*\*|__/g, "")
    .replace(/\\([\\`*_{}[\]()#+\-.!|>~])/g, "$1")
    .replace(/[ \t\u00a0]+/g, " ")
    .trim();
}

// Codes, pictures and links; and what changes every day, or "Learn again" would never find a page unchanged.
const skipKeys =
  /^(@(?!graph)|image|logo|thumbnail|url$|sameAs|sku$|mpn$|gtin|productID|position|inLanguage|priceValidUntil|date|review|aggregateRating|potentialAction|itemListElement$)/i;

/**
 * The hidden product data of a page as lines such as "name: Lamp, price: INR 1299". Each item of
 * a list has its own line, so a price stays with its size. The first line belongs to the caller's.
 */
function dataLines(data: unknown, key = "", depth = 0): string[] {
  if (depth > 20) return []; // no real page goes this deep, and each level costs time
  if (Array.isArray(data)) {
    if (data.some((item) => typeof item === "object")) {
      return ["", ...data.flatMap((item) => dataLines(item, key, depth + 1))];
    }
    return dataLines(data.join(", "), key);
  }
  if (typeof data === "object" && data !== null) {
    const item = data as Record<string, unknown>;
    const own: string[] = [];
    const below: string[] = [];
    for (const [name, value] of Object.entries(item)) {
      if (skipKeys.test(name) || name === "priceCurrency") continue;
      const isPrice = /price$/i.test(name) && typeof value !== "object" && item.priceCurrency;
      const [first, ...rest] = dataLines(
        isPrice ? `${item.priceCurrency} ${value}` : value,
        name,
        depth + 1,
      );
      if (first) own.push(first);
      for (const line of rest) below.push(line); // push(...rest) breaks on a very long list
    }
    return [own.join(", "), ...below];
  }
  if (typeof data !== "string" && typeof data !== "number") return [];
  // "https://schema.org/InStock" says something; other addresses don't.
  const text = `${data}`
    .replace(/^https?:\/\/schema\.org\//, "")
    .replace(/\s+/g, " ")
    .trim();
  return text && !/^https?:/.test(text) ? [`${key}: ${text}`] : [];
}

/** Hidden data becomes lines; any other block keeps its text. */
function blockText(lines: string[]): string[] {
  try {
    return [...new Set(jsonValues(lines.join("\n")).flatMap((data) => dataLines(data)))];
  } catch {
    return lines;
  }
}

/** Cloudflare puts all the hidden data of a page on one line: "{...} {...}". */
function jsonValues(text: string): unknown[] {
  const values: unknown[] = [];
  let start = 0;
  let depth = 0;
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const letter = text[i];
    if (quoted) {
      if (letter === "\\") i++;
      else if (letter === '"') quoted = false;
    } else if (letter === '"') quoted = true;
    else if (letter === "{" || letter === "[") depth++;
    else if ((letter === "}" || letter === "]") && --depth === 0) {
      values.push(JSON.parse(text.slice(start, i + 1)));
      start = i + 1;
    }
  }
  if (text.slice(start).trim()) throw new SyntaxError("Not only JSON");
  return values;
}

/** The title and description from the lines between the two "---" at the top. */
function topLines(lines: string[]): string[] {
  const kept: string[] = [];
  for (const line of lines) {
    const key = /^(title|description):/i.exec(line)?.[1];
    if (!key) continue;
    const text = line
      .slice(key.length + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
    if (text) kept.push(key.toLowerCase() === "title" ? `# ${text}` : text);
  }
  return kept;
}

/**
 * What is worth keeping of the Markdown Cloudflare makes from a page: no pictures,
 * no link addresses, no links to "Cart" or "Log in". Names and prices always stay.
 */
export function pageText(markdown: string): string {
  let lines = markdown
    .replace(/\r\n?/g, "\n")
    .normalize("NFC")
    .replace(picture, "")
    .replace(contact, (_, text: string, to: string) =>
      /\d{4}|@/.test(text) ? text : `${text} ${to}`,
    )
    .replace(whatsApp, (_, text: string, to: string) => `${text.trim() || "WhatsApp"} ${to}`)
    .split("\n")
    .map((line) => line.trim());
  const text: string[] = [];
  // push(...list) breaks on a very long list.
  const keep = (list: string[]) => {
    for (const line of list) text.push(line);
  };

  const topEnd = lines[0] === "---" ? lines.indexOf("---", 1) : -1;
  if (topEnd > 0) {
    keep(topLines(lines.slice(1, topEnd)));
    lines = lines.slice(topEnd + 1);
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (!/[\p{L}\p{N}₹$€£|`]/u.test(line)) continue; // empty, or only a bullet or a rule
    if (isMenu(line)) continue;
    if (line.startsWith("```")) {
      const end = lines.indexOf("```", i + 1);
      const stop = end < 0 ? lines.length : end;
      keep(blockText(lines.slice(i + 1, stop)));
      i = stop;
    } else if (/^[[{].*"@(context|type|graph)"/.test(line)) {
      keep(blockText([line]));
    } else {
      text.push(plain(line));
    }
  }

  return (
    text
      .filter(Boolean)
      .join("\n")
      // Some shops put the sign and the number on two lines.
      .replace(/(₹|\bRs\.?|\bINR)\n(?=\d)/gi, "$1 ")
      // Postgres refuses these two: an empty character, and half of an emoji.
      .replaceAll("\0", "")
      .replace(/\p{Cs}/gu, "")
  );
}

// Links too, but not a menu: call, email, WhatsApp, and an address that opens a map.
const contactLink =
  /\]\((?:tel:|mailto:|[^()\s]*(?:wa\.me\/|whatsapp\.com|\/\/maps\.|\/maps[/?]))/i;
const rights = /©|copyright|all rights reserved|powered by/i;

/**
 * What the top and bottom of a page say about the business: phone, address, opening hours.
 * Every line of links goes here, because shops repeat their whole menu there. Empty when there is
 * no number or email at all: a name alone says nothing new.
 */
export function contactText(markdown: string): string {
  const kept: string[] = [];
  let name = "";
  // The description and the hidden data come with every part of a page, and pageText has them already.
  const body = markdown.replace(/^---\n[\s\S]*?\n---(\n|$)|^```[\s\S]*?^```$/gm, "");
  for (const raw of body.split("\n")) {
    const line = raw.trim();
    const words = line.replace(picture, "").replace(link, "");
    if (/^#{1,6}\s/.test(line)) {
      name = line; // stays only when something below it stays
      continue;
    }
    if (!contactLink.test(line) && !/[\p{L}\p{N}]/u.test(words)) continue;
    // "© 2026 Priya Sarees" says nothing. With a pincode or a phone number in it, it does.
    if (rights.test(line) && !/\d{5}/.test(line)) continue;
    if (name) kept.push(name);
    name = "";
    kept.push(line);
  }
  const text = pageText(kept.join("\n"));
  return /(?:\p{N}\P{N}*){3}|@/u.test(text) ? text : "";
}
