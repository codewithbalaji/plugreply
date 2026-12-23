import { expect, test } from "vitest";
import { discoverMessage, type Site, setUp, text } from "./fakes";

const host = "priya.example.in";
const many = (count: number, path: (n: number) => string) =>
  Array.from({ length: count }, (_, i) => path(i + 1));

/** A website whose sitemap points to these lists, in this order. */
function siteOf(index: string, lists: Record<string, string[]>, front = text("home")): Site {
  const all = (tag: string, paths: string[]) =>
    paths.map((path) => `<${tag}><loc>https://${host}${path}</loc></${tag}>`).join("");
  const xml = (body: string) => ({ type: "application/xml", body });
  const site: Site = {
    [`${host}/robots.txt`]: { type: "text/plain", body: `Sitemap: https://${host}${index}` },
    [`${host}/`]: front,
    [host + index]: xml(`<sitemapindex>${all("sitemap", Object.keys(lists))}</sitemapindex>`),
  };
  for (const [list, paths] of Object.entries(lists)) {
    site[host + list] = xml(`<urlset>${all("url", paths)}</urlset>`);
  }
  return site;
}

/** The first 50 pages, as their number of the list they come from. */
async function first50(index: string, lists: Record<string, string[]>, front?: string) {
  const world = setUp(siteOf(index, lists, front));
  await world.deliver(discoverMessage);
  const paths = [...world.sources.values()].map(({ url }) => new URL(url).pathname);
  const counts: Record<string, number> = {};
  for (const path of paths) {
    const list = Object.keys(lists).find((name) => lists[name]?.includes(path)) ?? "no list";
    counts[list] = (counts[list] ?? 0) + 1;
  }
  return { paths, counts };
}

test("WordPress: its pages first, and posts with ordinary addresses last", async () => {
  const { paths, counts } = await first50("/wp-sitemap.xml", {
    "/wp-sitemap-posts-post-1.xml": many(60, (n) => `/delivery-story-${n}/`),
    "/wp-sitemap-posts-page-1.xml": ["/about/", "/our-team/", "/contacts/", "/faq/", "/delivery/"],
    "/wp-sitemap-taxonomies-category-1.xml": ["/category/news/"],
    "/wp-sitemap-taxonomies-post_tag-1.xml": many(20, (n) => `/tag/t${n}/`),
    "/wp-sitemap-users-1.xml": ["/author/priya/"],
  });
  expect(paths.slice(0, 7)).toEqual(
    ["/", "/delivery/", "/faq/", "/contacts/", "/about/", "/our-team/", "/category/news/"], //
  );
  expect(counts).toMatchObject({ "/wp-sitemap-posts-page-1.xml": 5 });
});

test("WooCommerce: every product before the first blog post", async () => {
  const { paths, counts } = await first50("/sitemap_index.xml", {
    "/post-sitemap.xml": many(60, (n) => `/story-${n}/`),
    "/page-sitemap.xml": ["/about/", "/shop/", "/contact/", "/refund_returns/", "/shipping/"],
    "/product-sitemap.xml": many(30, (n) => `/product/oil-${n}/`),
    "/product_cat-sitemap.xml": many(4, (n) => `/product-category/c${n}/`),
    "/post_tag-sitemap.xml": many(20, (n) => `/tag/t${n}/`),
  });
  expect(paths.slice(0, 4)).toEqual(["/", "/shipping/", "/refund_returns/", "/contact/"]);
  expect(counts).toMatchObject({
    "/page-sitemap.xml": 5,
    "/product_cat-sitemap.xml": 4,
    "/product-sitemap.xml": 30,
  });
  expect(paths.findIndex((path) => /story|tag/.test(path))).toBe(40);
});

test("Shopify: policies and pages, collections, then products, and no blog post", async () => {
  const { paths, counts } = await first50(
    "/sitemap.xml",
    {
      "/sitemap_products_1.xml": many(60, (n) => `/products/delivery-bag-${n}`),
      "/sitemap_pages_1.xml": ["/pages/our-story", "/pages/contact", "/pages/faqs"],
      "/sitemap_collections_1.xml": many(6, (n) => `/collections/c${n}`),
      "/sitemap_blogs_1.xml": ["/blogs/news", ...many(40, (n) => `/blogs/news/n${n}`)],
    },
    `<link href="//${host}/cdn/shop/t.css">${text("home")}`,
  );
  expect(paths.slice(0, 5)).toEqual(
    ["/", "/policies/shipping-policy", "/policies/refund-policy", "/pages/faqs", "/pages/contact"], //
  );
  expect(counts).toEqual({
    "no list": 5,
    "/sitemap_pages_1.xml": 3,
    "/sitemap_collections_1.xml": 6,
    "/sitemap_products_1.xml": 36,
  });
});

test("many lists of posts leave room for the list of products", async () => {
  const posts = many(12, (n) => `/post-sitemap${n}.xml`);
  const { counts } = await first50("/sitemap_index.xml", {
    ...Object.fromEntries(posts.map((list, i) => [list, [`/story-${i}/`]])),
    "/product-sitemap.xml": ["/product/oil/"],
  });
  expect(counts["/product-sitemap.xml"]).toBe(1);
});
