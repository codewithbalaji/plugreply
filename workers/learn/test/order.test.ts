import { expect, test } from "vitest";
import { discoverMessage, type Site, setUp, text } from "./fakes";

const host = "priya.example.in";
const many = (count: number, path: (n: number) => string) =>
  Array.from({ length: count }, (_, i) => path(i + 1));

/** A website whose sitemap points to these lists, in this order. */
function siteOf(index: string, lists: Record<string, string[]>, front = text("home")): Site {
  const all = (tag: string, paths: string[]) =>
    paths
      .map((path) => (path.startsWith("/") ? `https://${host}${path}` : path))
      .map((address) => `<${tag}><loc>${address}</loc></${tag}>`)
      .join("");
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

test.each([10, 30, 60])(
  "Shopify with %i collections: 10 of them, then products",
  async (collections) => {
    const { counts } = await first50(
      "/sitemap.xml",
      {
        "/sitemap_products_1.xml": many(80, (n) => `/products/saree-${n}`),
        "/sitemap_pages_1.xml": ["/pages/our-story", "/pages/contact", "/pages/faqs"],
        "/sitemap_collections_1.xml": many(collections, (n) => `/collections/c${n}`),
        "/sitemap_blogs_1.xml": many(20, (n) => `/blogs/news/n${n}`),
      },
      `<link href="//${host}/cdn/shop/t.css">${text("home")}`,
    );
    expect(counts).toEqual({
      "no list": 5,
      "/sitemap_pages_1.xml": 3,
      "/sitemap_collections_1.xml": 10,
      "/sitemap_products_1.xml": 32,
    });
  },
);

test("collections over the first 10 still come before blog posts", async () => {
  const { paths } = await first50("/sitemap_index.xml", {
    "/post-sitemap.xml": many(60, (n) => `/story-${n}/`),
    "/product-sitemap.xml": many(5, (n) => `/product/oil-${n}/`),
    "/product_cat-sitemap.xml": many(20, (n) => `/product-category/c${n}/`),
  });
  const kinds = paths.slice(1).map((path) => path.split(/[-/]/)[path.includes("category") ? 2 : 1]);
  expect(kinds.slice(0, 26)).toEqual([
    ...Array(10).fill("category"),
    ...Array(5).fill("product"),
    ...Array(10).fill("category"),
    "story",
  ]);
});

test("Shopify in 5 languages: different pages first, copies in other languages last", async () => {
  const languages = ["", "/hi", "/ta", "/te", "/en-us"];
  const { paths } = await first50(
    "/sitemap.xml",
    Object.fromEntries(
      languages.flatMap((l) => [
        [`${l}/sitemap_products_1.xml`, many(40, (n) => `${l}/products/saree-${n}`)],
        [`${l}/sitemap_pages_1.xml`, [`${l}/pages/about`, `${l}/pages/contact`]],
        [`${l}/sitemap_collections_1.xml`, many(5, (n) => `${l}/collections/c${n}`)],
      ]),
    ),
  );
  expect(paths.slice(0, 48).filter((path) => /^\/(hi|ta|te|en-us)\//.test(path))).toEqual([]);
  expect(paths.filter((path) => path.startsWith("/products/"))).toHaveLength(40);
});

test("only a language in front makes a copy", async () => {
  const { paths } = await first50("/sitemap.xml", {
    "/sitemap_pages_1.xml": ["/ac", "/tv/repair", "/repair", "/about"],
    "/sitemap_blogs_1.xml": ["/blog/one"],
  });
  expect(paths).toEqual(["/", "/ac", "/repair", "/about", "/blog/one", "/tv/repair"]);
});

test.each([
  ["posts", (n: number) => `/post-sitemap${n}.xml`],
  ["other things", (n: number) => `/pa_colour${n}-sitemap.xml`],
])("many lists of %s leave room for the list of products", async (_, name) => {
  const { counts } = await first50("/sitemap_index.xml", {
    ...Object.fromEntries(many(14, name).map((list, i) => [list, [`/thing-${i}/`]])),
    "/product-sitemap.xml": ["/product/oil/"],
    "https://[bad": [],
  });
  expect(counts["/product-sitemap.xml"]).toBe(1);
});

test("a list named in robots.txt is a list of ordinary pages, whatever its name", async () => {
  const world = setUp({
    [`${host}/robots.txt`]: { type: "text/plain", body: `Sitemap: https://${host}/priya.xml` },
    [`${host}/`]: text("home"),
    [`${host}/priya.xml`]: {
      type: "application/xml",
      body: `<urlset>${["/products/lamp", ...many(12, (n) => `/p${n}`)]
        .map((path) => `<loc>https://${host}${path}</loc>`)
        .join("")}</urlset>`,
    },
  });
  await world.deliver(discoverMessage);
  expect([...world.sources.values()].at(-1)?.url).toBe(`https://${host}/products/lamp`);
});
