import { existsSync, readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import robots from "../app/robots";
import sitemap from "../app/sitemap";
import { SiteData } from "../components/SiteData";
import { pageMetadata, site, sitePages } from "./site-pages";

const root = "apps/dashboard"; // vitest runs from the root

test("our address is production's", () => {
  expect(readFileSync(`${root}/wrangler.jsonc`, "utf8")).toContain(
    `"APP_ENV": "prod", "APP_URL": "${site}"`,
  );
});

test("each page in the list exists, and says that its own address is the true one", () => {
  for (const path of Object.keys(sitePages)) {
    const folder = `${root}/app${path === "/" ? "" : path}`;
    expect(existsSync(`${folder}/page.tsx`), folder).toBe(true);
    // The Terms say it in their layout: the words of their page are counted (yes-words.test.ts).
    const file = `${folder}/${path === "/terms" ? "layout" : "page"}.tsx`;
    const says = new RegExp(`pageMetadata\\(\\s*"${path}"`).test(readFileSync(file, "utf8"));
    expect(says, file).toBe(true);
  }
});

test("the sitemap has the pages in the list, with real dates", () => {
  const entries = sitemap();
  expect(entries.map(({ url }) => url)).toEqual(
    Object.keys(sitePages).map((path) => `https://bellreply.in${path}`),
  );
  for (const { lastModified } of entries) {
    expect(new Date(String(lastModified)).toISOString().slice(0, 10)).toBe(lastModified);
  }
});

test("robots.txt blocks nothing, so that Google can read which pages are closed", () => {
  expect(robots()).toEqual({
    rules: { userAgent: "*", allow: "/" },
    sitemap: "https://bellreply.in/sitemap.xml",
  });
});

test("a shared link has a picture of the size it says", () => {
  const image = pageMetadata("/help", "Help", "Answers").openGraph.images[0];
  const png = readFileSync(`${root}/public${image?.url}`);
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([image?.width, image?.height]);
});

test("the data for Google can be read, and invents no rating", () => {
  const html = renderToStaticMarkup(<SiteData />);
  const text = /^<script type="application\/ld\+json">(.*)<\/script>$/.exec(html)?.[1] ?? "";
  const types = JSON.parse(text)["@graph"].map((thing: { "@type": string }) => thing["@type"]);
  expect(types).toEqual(["Organization", "WebSite"]);
});
