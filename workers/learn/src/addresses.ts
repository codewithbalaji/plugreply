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

const page = 10;
const product = 5;
const post = 0;

/**
 * What a sitemap lists, by its name: page, product or post, or 20 when it says "page" itself.
 * An ordinary WordPress post has an address like any page, so only its list tells.
 */
export function listRank(sitemap: string): number {
  // WordPress calls its lists "wp-sitemap-posts-page-1.xml", Shopify "sitemap_products_1.xml".
  const name = new URL(sitemap).pathname
    .toLowerCase()
    .replace(/wp-sitemap-(posts|taxonomies)-|sitemap_/, "");
  if (name.includes("page")) return 20;
  const words = name.split(/[^a-z_]+|_(?=\d)/); // "product_cat", a page of many products, stays whole
  const has = (kinds: string) => kinds.split(" ").some((kind) => words.includes(kind));
  if (has("post posts blog blogs news tag tags post_tag product_tag author authors users")) {
    return post;
  }
  return has("product products") ? product : page;
}

/** Higher is read first. The home page (100) is set by discover. `rank` is its list's. */
export function priority(url: URL, rank = page): number {
  const path = url.pathname.toLowerCase();
  // These come before the words: "/products/delivery-bag" isn't about delivery.
  if (rank === post || /^\/((blogs?|news|tag|product-tag|author)\/|\d{4}\/\d\d\/)/.test(path)) {
    return post;
  }
  if (rank === product || /^\/products?\//.test(path)) return product;
  const words = path.split(/[^a-z0-9]+/);
  const group = important.findIndex((set) => words.some((word) => set.has(word)));
  return group < 0 ? page : 90 - group * 10;
}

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
