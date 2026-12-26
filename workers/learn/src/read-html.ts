const maxLinks = 1000;

const named: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  middot: "·",
  bull: "•",
  raquo: "»",
  lsquo: "‘",
  rsquo: "’",
};

/** HTMLRewriter and sitemaps give "&amp;" as it is written. */
export function decodeEntities(text: string): string {
  return text.replace(
    /&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,6}));/gi,
    (all, ten, hex, name) => {
      if (name) return named[name.toLowerCase()] ?? all;
      const code = ten ? Number(ten) : Number.parseInt(hex, 16);
      return code <= 0x10ffff ? String.fromCodePoint(code) : all;
    },
  );
}

/** The title, the name that the website gives itself, and the links of a web page, in one pass. */
export async function readHtml(html: ArrayBuffer) {
  let titles = 0;
  let title = "";
  let siteName = "";
  let base: string | undefined;
  let shopify = false;
  const links: string[] = [];
  const isShopify = {
    element: () => {
      shopify = true;
    },
  };
  const rewriter = new HTMLRewriter()
    .on("title", {
      element: () => void titles++,
      text: (part) => {
        if (titles === 1) title += part.text; // later ones belong to drawings
      },
    })
    .on('meta[property="og:site_name"]', {
      element: (tag) => {
        siteName ||= cleanTitle(tag.getAttribute("content") ?? "");
      },
    })
    .on("base[href]", {
      element: (tag) => {
        const href = tag.getAttribute("href") ?? "";
        if (href.length <= 1000) base ??= decodeEntities(href); // it is joined to every link
      },
    })
    .on("a[href]", {
      element: (tag) => {
        if (links.length < maxLinks) links.push(decodeEntities(tag.getAttribute("href") ?? ""));
      },
    })
    .on('link[href*="cdn.shopify.com"]', isShopify)
    .on('link[href*="/cdn/shop/"]', isShopify);
  try {
    await rewriter.transform(new Response(html)).arrayBuffer();
  } catch {
    // It gives up on odd HTML, such as <select><title>. What it found until there still counts.
  }
  return { title: cleanTitle(title), siteName: siteName || undefined, links, base, shopify };
}

/** Only the start of the page is read, because the title is there and big pages cost CPU time. */
export async function readTitle(html: ArrayBuffer): Promise<string | null> {
  return (await readHtml(html.slice(0, 200_000))).title || null;
}

/** Postgres refuses a NUL and half an emoji, which "&#0;" or our own cut can leave. */
const cleanTitle = (title: string) =>
  decodeEntities(title.slice(0, 1000))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200)
    .replace(/\p{Cs}/gu, "")
    .replaceAll("\0", "");

const letters = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/** The parts of a title that can be a name: "Home | Priya Boutique" gives only "Priya Boutique". */
const nameParts = (title: string) =>
  title
    .split(/ [|–—·•»:-] |\||: /)
    .map((part) => part.trim().replace(/^welcome to /i, ""))
    .filter(
      (part) =>
        part &&
        !/^(home ?page|home|welcome|index|official (site|website|store)|my (site|website|store|shop|blog)( \d+)?)$/i.test(
          part,
        ),
    );

/**
 * How many letters of the address these words give, one after the other from its start, each as a whole word or with its
 * first letter: "Kaveri Digital Prints" gives all of "kaveriprints", and "Kaveri Crane Services" 3 of "kcscranes".
 */
function lettersGiven(part: string, site: string): number {
  const words = part.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  let given = 0;
  for (const [at, word] of words.entries()) {
    if (site.startsWith(word, given)) given += word.length;
    else if (word[0] === site[given]) given++;
    else if (at === 0) return 0; // "Buy at Priya Boutique" isn't a name
  }
  return given;
}

/** The part that is like the website's address, if there is one. */
function likeAddress(parts: string[], site: string): string | undefined {
  const exact = parts.find((part) => letters(part) === site);
  if (exact) return exact;
  const given = parts.map((part) => lettersGiven(part, site));
  const most = Math.max(0, ...given);
  if (most > 2 || (most === 2 && site.length === 2)) return parts[given.indexOf(most)];
  return parts.find((part) => {
    const name = letters(part);
    return name.length > 2 && (site.includes(name) || (site.length > 2 && name.includes(site)));
  });
}

/**
 * The business's name, from the title of its home page and the name that the website gives itself. Empty when we can't
 * know: then the address stays, which the owner sees at once as something to change. The first part of a long title is
 * often only what people search for: "Crane Rental Chennai | Mobile Crane Hire | ...".
 */
export function businessName(title: string, host: string, siteName = ""): string {
  const address = host.replace(/^www\./, "");
  const site = letters(address.split(".")[0] ?? "");
  const own = nameParts(siteName.toLowerCase().replace(/^www\./, "") === address ? "" : siteName);
  const parts = nameParts(title);
  const like = likeAddress(own, site) ?? likeAddress(parts, site);
  if (like) return like;
  if (own.length === 1 && own[0]) return own[0];
  // A title in Hindi or Tamil is never like an address, so that says nothing against it.
  const [first = ""] = parts;
  return parts.length === 1 || !letters(first) ? first : "";
}
