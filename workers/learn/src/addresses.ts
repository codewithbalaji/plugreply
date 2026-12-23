import { bareHost } from "./fetch-page";
import { decodeEntities } from "./read-html";

const files =
  /\.(jpe?g|png|gif|webp|avif|svg|ico|bmp|css|js|json|xml|txt|csv|pdf|docx?|xlsx?|pptx?|zip|rar|gz|apk|mp3|mp4|webm|mov|woff2?|ttf)$/i;

const privatePlaces = new Set(
  "cart basket checkout checkouts login log-in signin sign-in signup sign-up register logout account my-account wishlist search admin wp-admin wp-login.php wp-json cdn-cgi feed feeds".split(
    " ",
  ),
);

// They change nothing on the page, or they do something (add-to-cart).
const uselessParams =
  /^(utm_.*|gclid|gbraid|wbraid|gad_source|gad_campaignid|fbclid|msclkid|igshid|mc_cid|mc_eid|srsltid|ref|variant|sort_by|orderby|add-to-cart|add_to_wishlist|replytocom|share|_pos|_sid|_ss|_psq|_fid)$/i;

/** A clean address on the bot's website, or undefined when there is nothing to read there. */
export function pageAddress(href: string, from: string | URL, home: URL): URL | undefined {
  // The database can't index very long addresses.
  if (href.length > 1000 || !URL.canParse(href, from)) return;
  const url = new URL(href, from);
  if (url.protocol !== "https:" && url.protocol !== "http:") return;
  if (url.port || url.username || bareHost(url.hostname) !== bareHost(home.hostname)) return;
  url.protocol = home.protocol;
  url.hostname = home.hostname;
  url.hash = "";
  if (url.search) {
    const all = [...url.searchParams];
    const useful = all.filter(([name]) => !uselessParams.test(name));
    // Written once: deleting them one by one writes the whole address each time.
    if (useful.length < all.length) url.search = new URLSearchParams(useful).toString();
  }
  if (files.test(url.pathname) || url.href.length > 1000) return;
  if (
    url.pathname
      .toLowerCase()
      .split("/")
      .some((part) => privatePlaces.has(part))
  )
    return;
  return url;
}

/** The same for "/about", "/about/" and "/about/index.html". Empty for the home page. */
export const pageKey = (url: URL) =>
  url.pathname.replace(/\/(index\.(html?|php))?$/i, "") + url.search;

const important = [
  "shipping delivery deliveries dispatch courier",
  "return returns refund refunds exchange exchanges cancellation cancellations",
  "faq faqs help questions",
  "contact contacts contactus location locations visit hours timings",
  "price prices pricing rates fees charges packages plans services menu",
].map((words) => new Set(words.split(" ")));

export const ordinary = 10;
/** Collections, categories, and lists of a kind we don't know. discover puts most of them behind the products. */
export const group = 8;
export const product = 5;
const post = 0;

/**
 * What a sitemap lists, by its name: page, group, product or post, or 20 when it says "page" itself.
 * An ordinary WordPress post has an address like any page, so only its list tells.
 */
export function listRank(sitemap: string): number {
  // WordPress calls its lists "wp-sitemap-posts-page-1.xml", Yoast "page-sitemap.xml", Shopify
  // "sitemap_pages_1.xml". What is left is the kind.
  const kind = (new URL(sitemap).pathname.split("/").pop() ?? "")
    .toLowerCase()
    .replace(/\.(xml|php).*$/, "")
    .replace(/^wp-sitemap-(posts-|taxonomies-)?|sitemap|\d+/g, "")
    .replace(/^[-_]+|[-_]+$/g, "");
  if (kind.includes("page")) return 20;
  if (kind === "" || kind === "index") return ordinary;
  if (/^((blog[-_]?)?posts?|blogs?|news|((post|product)[-_])?tags?|authors?|users?)$/.test(kind)) {
    return post;
  }
  return /^(store[-_])?products?$/.test(kind) ? product : group;
}

// Also behind a language: "/hi/products/lamp".
const language = "^(?:/[a-z]{2}(?:-[a-z]{2,4})?)?/";
const posts = new RegExp(
  `${language}(?:(?:blogs?|news|posts?|tag|product-tag|author)/|\\d{4}/\\d\\d/)`,
);
const products = new RegExp(`${language}(?:products?|product-page)/`);
const groups = new RegExp(`${language}(?:collections|category|product-category)/`);

/** Higher is read first. The home page (100) is set by discover. `rank` is its list's. */
export function priority(url: URL, rank = ordinary): number {
  const path = url.pathname.toLowerCase();
  if (rank === post || rank === product) return rank;
  // These come before the words: "/products/delivery-bag" isn't about delivery. In a list of pages
  // they are pages all the same.
  if (rank !== 20) {
    if (posts.test(path)) return post;
    if (products.test(path)) return product;
    if (groups.test(path)) return group;
  }
  const words = path.split(/[^a-z0-9]+/);
  const found = important.findIndex((set) => words.some((word) => set.has(word)));
  return found < 0 ? Math.min(rank, ordinary) : 90 - found * 10;
}

/** The key of the same page without its language, "/about" for "/hi/about". */
export const originalKey = (key: string) => key.replace(/^\/[a-z]{2}(-[a-z]{2,4})?(?=\/.)/i, "");

/** The addresses in a sitemap. A plain search, because a big file must not use up the CPU time. */
export function sitemapAddresses(xml: string, max: number): string[] {
  const found: string[] = [];
  let at = 0;
  while (found.length < max) {
    const start = xml.indexOf("<loc>", at);
    const end = start < 0 ? -1 : xml.indexOf("</loc>", start);
    if (end < 0) break;
    const text = xml.slice(start + 5, end).trim();
    found.push(decodeEntities(text.startsWith("<![CDATA[") ? text.slice(9, -3).trim() : text));
    at = end;
  }
  return found;
}
