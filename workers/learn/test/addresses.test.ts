import { expect, test } from "vitest";
import { listRank, pageAddress, pageKey, priority, sitemapAddresses } from "../src/addresses";
import { businessName, readHtml } from "../src/read-html";

const home = new URL("https://www.priya.example.in/");
const clean = (href: string) => pageAddress(href, home, home)?.href;

test("cleans addresses", () => {
  expect(clean("/about#team")).toBe("https://www.priya.example.in/about");
  expect(clean("http://priya.example.in/a?id=3&utm_source=x&fbclid=y")).toBe(
    "https://www.priya.example.in/a?id=3",
  );
  expect(clean("/saree?variant=12")).toBe("https://www.priya.example.in/saree");
  expect(clean("/shop?add-to-cart=9")).toBe("https://www.priya.example.in/shop");
  expect(pageKey(new URL("/a/", home))).toBe(pageKey(new URL("/a", home)));
});

test.each([
  "https://other.example.com/",
  "mailto:priya@example.in",
  "tel:+919999999999",
  "javascript:alert(1)",
  "https://priya.example.in:8080/",
  "/photo.JPG",
  "/price-list.pdf",
  "/cart",
  "/my-account/orders",
  "/wp-login.php",
  "/feeds/posts/default",
  "https://[bad",
  `/${"a".repeat(1100)}`,
])("skips %s", (href) => expect(clean(href)).toBeUndefined());

test("puts the pages customers ask about first", () => {
  const order = [
    "/shipping-policy",
    "/pages/returns",
    "/faq",
    "/contacts/",
    "/our-services",
    "/about",
  ];
  const values = order.map((path) => priority(new URL(path, home)));
  expect(values).toEqual([90, 80, 70, 60, 50, 10]);
  const rank = (path: string, list?: number) => priority(new URL(path, home), list);
  expect(rank("/contact-us")).toBe(60);
  expect([rank("/products/delivery-bag"), rank("/product/delivery-bag/")]).toEqual([5, 5]);
  for (const path of [
    "/blogs/news/returns",
    "/blog/faq",
    "/news/returns",
    "/2026/12/delivery/",
    "/tag/returns/",
    "/product-tag/returns/",
    "/author/contact/",
    "/post/returns", // Wix
    "/en/blog/returns",
  ]) {
    expect(rank(path), path).toBe(0);
  }
  expect([rank("/hi/products/lamp"), rank("/product-page/lamp")]).toEqual([5, 5]);
  expect([rank("/collections/delivery-bags"), rank("/product-category/oil/")]).toEqual([8, 8]);
  expect(rank("/1008/about/")).toBe(10); // a number, not a date
  // A manufacturer's ordinary pages, in a list that says so
  expect([rank("/products/pump-1/", 20), rank("/news/", 20), rank("/about/", 20)]).toEqual([
    10, 10, 10,
  ]);
  // An address says nothing here, its list does.
  expect([rank("/delivery-in-chennai/", 0), rank("/delivery-bag/", 5)]).toEqual([0, 5]);
});

test.each([
  ["wp-sitemap-posts-page-1.xml", 20],
  ["page-sitemap.xml", 20],
  ["sitemap_pages_1.xml", 20],
  ["sitemap.xml", 10],
  ["sitemap_index.xml", 10],
  ["sitemap-0.xml", 10],
  ["product_cat-sitemap.xml", 8],
  ["product-category-sitemap.xml", 8],
  ["wp-sitemap-taxonomies-product_cat-1.xml", 8],
  ["wp-sitemap-taxonomies-category-1.xml", 8],
  ["sitemap_collections_1.xml", 8],
  ["post-office-services-sitemap.xml", 8],
  ["gallery-sitemap.xml", 8],
  ["wp-sitemap-posts-product-1.xml", 5],
  ["product-sitemap2.xml", 5],
  ["sitemap_products_1.xml?from=1&to=9", 5],
  ["store-products-sitemap.xml", 5],
  ["wp-sitemap-posts-post-1.xml", 0],
  ["post-sitemap2.xml", 0],
  ["blog-posts-sitemap.xml", 0],
  ["sitemap_blogs_1.xml", 0],
  ["post_tag-sitemap.xml", 0],
  ["product_tag-sitemap.xml", 0],
  ["author-sitemap.xml", 0],
  ["wp-sitemap-users-1.xml", 0],
])("the list %s", (name, rank) => {
  expect(listRank(`https://my-blog-page.example.in/${name}`)).toBe(rank);
});

test("reads the addresses in a sitemap, without its pictures", () => {
  const xml = `<urlset><url><loc> https://x.in/a?b=1&amp;c=2 </loc><image:loc>https://x.in/a.jpg</image:loc></url>
<url><loc><![CDATA[https://x.in/b]]></loc></url><url><loc>https://x.in/cut`;
  expect(sitemapAddresses(xml, 10)).toEqual(["https://x.in/a?b=1&c=2", "https://x.in/b"]);
  expect(sitemapAddresses(xml, 1)).toHaveLength(1);
});

test("reads the title and links of a page", async () => {
  const html = `<head><title>Priya &amp; Sons &#8211;
  Sarees</title><link href="//www.x.in/cdn/shop/t.css"></head>
<svg><title>Bag</title></svg><a href="/a?x=1&amp;y=2">A</a><a>none</a>`;
  expect(await readHtml(new TextEncoder().encode(html).buffer as ArrayBuffer)).toEqual({
    title: "Priya & Sons – Sarees",
    siteName: undefined,
    links: ["/a?x=1&y=2"],
    base: undefined,
    shopify: true,
  });
});

test.each([
  ["Home | Priya Boutique", "Priya Boutique"],
  ["Priya Boutique – Sarees in Chennai", "Priya Boutique"],
  ["Buy silk sarees online | Priya Boutique", "Priya Boutique"],
  ["Welcome to Priya Boutique", "Priya Boutique"],
  ["Sri-Lakshmi Stores", "Sri-Lakshmi Stores"],
  ["பிரியா பூட்டிக் | முகப்பு", "பிரியா பூட்டிக்"],
  ["Home", ""],
  ["", ""],
])("the business's name in %s", (title, name) => {
  expect(businessName(title, "www.priyaboutique.in")).toBe(name);
});

test.each([
  // The name is not in front, and the first part is what people search for.
  [
    "Crane Rental Chennai | Mobile Crane Hire | Kaveri Lifters",
    "kaverilifters.in",
    "Kaveri Lifters",
  ],
  [
    "Crane Rental Chennai | Mobile Crane Hire | Kaveri Crane Services",
    "kcscranes.in",
    "Kaveri Crane Services",
  ],
  [
    "Prints Chennai | Kaveri Digital Prints Pvt Ltd",
    "kaveriprints.in",
    "Kaveri Digital Prints Pvt Ltd",
  ],
  ["Cranes | Kaveri Cranes Pvt Ltd", "kavericranes.in", "Kaveri Cranes Pvt Ltd"],
  ["Sri Lakshmi Stores - Sarees", "slstores.co.in", "Sri Lakshmi Stores"],
  ["KR Textiles | Sarees", "kr.in", "KR Textiles"],
  ["Priya | Buy at Priya Boutique Online", "priyaboutique.in", "Priya"],
  // Nothing is like the address: it stays, and the first part isn't taken for the name.
  ["Crane Rental Chennai | Mobile Crane Hire | Kaveri Lifters", "liftandshift.in", ""],
  ["Crane Rental Chennai | Mobile Crane Hire", "kaverilifters.in", ""],
])("the business's name in %s on %s", (title, host, name) => {
  expect(businessName(title, host)).toBe(name);
});

test.each([
  ["Kaveri Lifters", "Kaveri Lifters"],
  ["Kaveri Lifters | Cranes", ""], // not like the address, and which part is it?
  ["www.LiftAndShift.in", ""],
  ["My Site 1", ""],
  ["Home", ""],
  ["", ""],
])("the website calls itself %s", (own, name) => {
  const title = "Crane Rental Chennai | Mobile Crane Hire | Kaveri";
  expect(businessName(title, "liftandshift.in", own)).toBe(name);
});

test("the name tag wins over the title, but not when only the title is like the address", () => {
  const name = (title: string, own: string) => businessName(title, "www.priyaboutique.in", own);
  expect(name("Priya Boutique | Sarees", "Priya Boutique & Sons")).toBe("Priya Boutique & Sons");
  expect(name("Buy sarees | Priya Boutique", "Silk Sarees Chennai")).toBe("Priya Boutique");
  expect(name("Home", "Asha Silks")).toBe("Asha Silks");
});

test("reads the name that a website gives itself, the first one that isn't empty", async () => {
  const tag = (name: string) => `<meta property="og:site_name" content="${name}">`;
  const { siteName } = await readHtml(
    new TextEncoder().encode(`${tag(" ")}${tag("Priya &amp;\n Sons")}${tag("No")}`)
      .buffer as ArrayBuffer,
  );
  expect(siteName).toBe("Priya & Sons");
});

test("knows the home page and folders by their other names", () => {
  const key = (path: string) => pageKey(new URL(path, home));
  for (const path of ["/", "/index.html", "/index.htm", "/index.php"]) expect(key(path)).toBe("");
  expect(key("/about/index.html")).toBe(key("/about"));
  expect(key("/my-index.html")).toBe("/my-index.html");
});

const bytes = (html: string) => new TextEncoder().encode(html).buffer as ArrayBuffer;

test("a title never holds what the database refuses", async () => {
  const title = async (text: string) => (await readHtml(bytes(`<title>${text}</title>`))).title;
  expect(await title("Pri&#0;ya &#xD800;Shop")).toBe("Priya Shop");
  expect(await title(`${"a".repeat(199)}😀`)).toBe("a".repeat(199));
});

test("odd HTML keeps what was found before it, and a very long base is ignored", async () => {
  const odd = await readHtml(
    bytes("<title>Priya</title><a href='/a'>a</a><select><title>x</title></select>"),
  );
  expect(odd).toMatchObject({ title: "Priya", links: ["/a"] });
  const long = await readHtml(bytes(`<base href="/${"a".repeat(1000)}">`));
  expect(long.base).toBeUndefined();
});

test("many useless parameters go in one step", () => {
  const junk = Array.from({ length: 80 }, (_, i) => `utm_${i}=1`).join("&");
  expect(clean(`/a?${junk}&id=3&q=a%20b`)).toBe("https://www.priya.example.in/a?id=3&q=a+b");
});
