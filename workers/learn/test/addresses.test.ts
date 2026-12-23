import { expect, test } from "vitest";
import { pageAddress, pageKey, priority, sitemapAddresses } from "../src/addresses";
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
  "https://[bad",
  `/${"a".repeat(1100)}`,
])("skips %s", (href) => expect(clean(href)).toBeUndefined());

test("puts the pages customers ask about first", () => {
  const order = [
    "/shipping-policy",
    "/pages/returns",
    "/faq",
    "/contact-us",
    "/our-services",
    "/about",
  ];
  const values = order.map((path) => priority(new URL(path, home)));
  expect(values).toEqual([90, 80, 70, 60, 50, 0]);
  expect(priority(new URL("/products/delivery-bag", home))).toBe(0);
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
