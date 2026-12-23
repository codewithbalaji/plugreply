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

/** The title and links of a web page, in one pass. */
export async function readHtml(html: ArrayBuffer) {
  let titles = 0;
  let title = "";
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
  return { title: cleanTitle(title), links, base, shopify };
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

/** "Home | Priya Boutique" gives "Priya Boutique". */
export function businessName(title: string, host: string): string {
  const parts = title
    .split(/ [|–—·•»:-] |\||: /)
    .map((part) => part.trim().replace(/^welcome to /i, ""))
    .filter(
      (part) =>
        part && !/^(home ?page|home|welcome|index|official (site|website|store))$/i.test(part),
    );
  const site = letters(host.replace(/^www\./, "").split(".")[0] ?? "");
  const like = (part: string) => {
    const name = letters(part);
    return name.length > 2 && (site.includes(name) || (site.length > 2 && name.includes(site)));
  };
  return parts.find((part) => letters(part) === site) ?? parts.find(like) ?? parts[0] ?? "";
}
