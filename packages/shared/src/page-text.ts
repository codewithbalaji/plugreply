// "[text](address)", where the address may hold one pair of brackets.
const link = /\[([^[\]]*)\]\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g;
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

/** The number or email behind a call, email or WhatsApp link: what visitors ask for. */
function reachedBy(address: string): string | undefined {
  // Cloudflare hides emails on its customers' websites, with a new key on every visit.
  const hidden = /\/cdn-cgi\/l\/email-protection#((?:[\da-f]{2}){2,100})/i.exec(address)?.[1];
  if (hidden) {
    const [key = 0, ...codes] = (hidden.match(/../g) ?? []).map((code) =>
      Number.parseInt(code, 16),
    );
    return emailIn(String.fromCharCode(...codes.map((code) => code ^ key)));
  }
  if (!/^(?:tel|callto|mailto|whatsapp):|wa\.me\/|whatsapp\.com\/send/i.test(address)) return;
  let to = address;
  try {
    to = decodeURIComponent(address);
  } catch {} // a stray "%": as it stands
  if (/^mailto:/i.test(to)) return emailIn(to.slice(7));
  const phone = /^(?:tel|callto):([^;?]{1,40})/i.exec(to)?.[1];
  if (phone) return /\d/.test(phone) ? phone.trim() : undefined;
  // Not "wa.me/message/...", which has no number.
  const digits = /(?:wa\.me\/|[?&]phone=)([+\d\s()-]{8,25})/i.exec(to)?.[1]?.replace(/\D/g, "");
  return digits && digits.length >= 8 && digits.length <= 15 ? digits : undefined;
}

const emailIn = (text: string) => /[^\s@,;?&]{1,64}@[^\s@,;?&]{1,190}/.exec(text)?.[0];

// "[\[email protected\]](...)": the inner brackets would hide the link around them.
const hiddenEmail = /\[\\?\[(email.protected)\\?\]\]/gi;

/** No pictures, and the number or email of every call, email and WhatsApp link in plain sight. */
function openLinks(markdown: string): string {
  return markdown
    .replace(/\r\n?/g, "\n")
    .normalize("NFC")
    .replace(hiddenEmail, "[$1]")
    .replace(picture, "")
    .replace(link, (whole, text: string, address: string, at: number, all: string) => {
      const isHidden = address.includes("/cdn-cgi/l/email-protection");
      const to = reachedBy(address);
      if (!to) return isHidden ? "" : whole;
      const words = isHidden ? text.replace(/email.protected/i, "").trim() : text.trim();
      const known = to.includes("@")
        ? words.includes(to)
        : westernDigits(words).replace(/\D/g, "").includes(to.replace(/\D/g, "").slice(-8));
      const name = words || (/whatsapp|wa\.me/i.test(address) ? "WhatsApp" : "");
      const next = all[at + whole.length] === "[" ? " " : "";
      return `${known ? words : `${name} ${to}`.trim()}${next}`;
    });
}

/** "९८७" as "987". In every Indian script a zero's code ends in 6. */
const westernDigits = (text: string) =>
  text.replace(/[\u0900-\u0d7f]/g, (letter) =>
    /\p{Nd}/u.test(letter) ? `${(letter.charCodeAt(0) - 6) & 15}` : letter,
  );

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
  let lines = openLinks(markdown)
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

const map = /\/\/maps\.|\/maps[/?]|\/\/g\.page\//i;
const time = /\d\s*(?:(?:am|pm)\b|[ap]\.m|बजे|மணி)|\d:\d\d|\b24\s*(?:hours|hrs|x\s*7|\/\s*7)/i;

/** Does it hold what a visitor asks for: a number to call, a pincode, an email, opening hours, a place? */
function isUseful(words: string, address = ""): boolean {
  if (/[^\s@]@[^\s@]/.test(words)) return true;
  if (map.test(address) && /[,\p{N}]/u.test(words)) return true; // not only "Find us"
  const line = westernDigits(words);
  if (time.test(line)) return true;
  // Years don't count.
  return line.replace(/(?<!\d)(?:19|20)\d\d(?!\d)/g, "").replace(/\D/g, "").length >= 6;
}

/**
 * What the top and bottom of a page say about the business: phone, address, opening hours. Of a
 * line of links only the useful ones stay, because shops repeat their whole menu there; other
 * lines stay, or an address on three lines would lose two. Empty when nothing at all is useful.
 */
export function contactText(markdown: string): string {
  const kept: string[] = [];
  let useful = false;
  let heading = "";
  let isData = false; // hidden data comes with every part of a page, and pageText has it already
  // So does the description at the very top. A "---" further down is only a line across the page.
  const top = /^---\n(?=(?:title|description|image):)[\s\S]*?\n---(?:\n|$)/;
  const text = markdown.replace(/\r\n?/g, "\n").replace(top, "");
  for (const raw of text.split("\n")) {
    if (raw.startsWith("```")) isData = !isData;
    if (isData || raw.startsWith("```")) continue;
    const line = raw.replace(picture, "").replace(hiddenEmail, "[$1]").trim();
    const isLinks = line.includes("](") && !/[\p{L}\p{N}]/u.test(line.replace(link, ""));
    const words = isLinks
      ? [...line.matchAll(link)]
          .map(([whole, , address]) => ({ words: openLinks(whole), address }))
          .filter((one) => isUseful(one.words.replace(link, "$1"), one.address))
          .map((one) => one.words)
          .join(" ")
      : openLinks(line);
    if (!/[\p{L}\p{N}]/u.test(words)) continue;
    const isWanted = isLinks || isUseful(words.replace(link, "$1"));
    if (!isWanted) {
      if (/^#{1,6}\s/.test(line)) {
        heading = line; // stays only when something below it stays
        continue;
      }
      // "© 2026 Priya Sarees" says nothing. With a phone number in it, it does.
      if (/©|copyright|all rights reserved|powered by/i.test(line)) continue;
    }
    useful ||= isWanted;
    if (heading) kept.push(heading);
    heading = "";
    kept.push(words);
  }
  return useful ? pageText(kept.join("\n")) : "";
}

/**
 * The same text under a heading that says what it holds. A bare phone number says too little for
 * the search: measured with `pnpm evals`, it came 13th for "what is your phone number?" under the
 * page's title, and 3rd under this one.
 */
export function nameContact(contact: string): string {
  const line = westernDigits(contact).replace(/(?<!\d)(?:19|20)\d\d(?!\d)/g, "");
  const phone = /\d(?:[ .()+/-]*\d){7,}/g;
  const holds = [
    line.search(phone) >= 0 && "phone number",
    /[^\s@]@[^\s@]/.test(line) && "email",
    /(?<!\d)\d{3} ?\d{3}(?!\d)/.test(line.replace(phone, "")) && "address", // a pincode
    time.test(line) && "opening hours",
  ];
  // Its own headings go one step down, or the first one would take this one's place.
  return `# ${["Contact", ...holds.filter(Boolean)].join(", ")}\n${contact.replace(/^# /gm, "## ")}`;
}
