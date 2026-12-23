import { expect, test } from "vitest";
import { discoverMessage, type Site, setUp } from "./fakes";

const pages = import.meta.glob("../../../evals/store/pages/*.html", {
  eager: true,
  query: "?raw",
  import: "default",
});
const lists = import.meta.glob("../../../evals/store/*.{txt,xml}", {
  eager: true,
  query: "?raw",
  import: "default",
});

const host = "kaveri-crafts.example";
const site: Site = {};
for (const [file, body] of Object.entries(pages)) {
  const name = file.split("/").at(-1)?.slice(0, -5).replaceAll("__", "/");
  site[name === "index" ? `${host}/` : `${host}/${name}`] = body;
}
for (const [file, body] of Object.entries(lists)) {
  site[`${host}/${file.split("/").at(-1)}`] = {
    type: file.endsWith(".txt") ? "text/plain" : "application/xml",
    body,
  };
}

test("learns the made-up shop", async () => {
  // Its sitemap leaves the staff page out, so a second list names it.
  site[`${host}/staff.xml`] = {
    type: "application/xml",
    body: `<urlset><url><loc>https://${host}/pages/staff-only</loc></url></urlset>`,
  };
  const robots = site[`${host}/robots.txt`] as { type: string; body: string };
  site[`${host}/robots.txt`] = {
    ...robots,
    body: `${robots.body}\nSitemap: https://${host}/staff.xml\n`,
  };

  const world = setUp(site, { websiteUrl: `https://${host}` });
  await world.deliver(discoverMessage);
  expect(world.names).toEqual(["Kaveri Crafts"]);
  const order = [...world.sources.values()].map((source) => new URL(source.url).pathname);
  const place = (path: string) => order.indexOf(path);
  const firsts = [
    "/",
    "/pages/shipping",
    "/pages/returns",
    "/pages/faq",
    "/pages/contact",
    "/pages/about",
  ];
  const places = firsts.map(place);
  expect(places).toEqual([...places].sort((a, b) => a - b));
  expect(places[0]).toBe(0);

  await world.drain();
  expect(world.internet.visits.some((url) => url.includes("staff-only"))).toBe(false);
  const learned = [...world.sources.values()].filter((source) => source.status === "learned");
  expect(learned).toHaveLength(Object.keys(pages).length - 1);
  expect(world.job).toMatchObject({ status: "done", skipped: 1, failed: 0 });
  // This number is only at the bottom of the home page, among a long menu.
  const home = learned.find((source) => new URL(source.url).pathname === "/");
  expect(home?.chunks[0]?.content).toContain("90000 00007");
  expect(home?.chunks[0]?.content).not.toContain("Gift wrapping");
});
