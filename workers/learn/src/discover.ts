import type { JobError, LearnMessage } from "@plugreply/shared/schemas/learning";
import { websiteHost } from "@plugreply/shared/website";
import { pageAddress, pageKey, priority, sitemapAddresses } from "./addresses";
import { type Deps, TryAgain } from "./deps";
import { createVisitor } from "./fetch-page";
import { businessName, readHtml } from "./read-html";
import { rulesFrom } from "./robots";

// Cloudflare's free plan allows 50 requests a run. 26 for the website and DNS, 4 for the
// database, and 20 batches of 100 messages for the biggest plan's 2,000 pages.
const visitorRequests = 26;
const maxPages = 2000;
const maxBlocked = 50;
const maxSitemaps = 10;
const maxFollowed = 20;
const maxFollowedBytes = 4 * 1024 * 1024; // reading links in more than this could use up the CPU time
const batchSize = 100;

const shopifyPolicies = ["shipping-policy", "refund-policy", "privacy-policy", "terms-of-service"];

/** Finds the pages of a website and queues one message for each. Safe to run twice. */
export async function discover(jobId: string, last: boolean, deps: Deps): Promise<string> {
  const { store } = deps;
  const job = await store.getJob({ jobId });
  if (!job || !["queued", "running"].includes(job.status)) return "ignored";

  const fail = async (error: JobError, detail?: string) => {
    await store.failJob({ jobId, error, detail });
    return error;
  };
  const closed = () => {
    if (!last) throw new TryAgain();
    return fail("website_closed");
  };

  const site = websiteHost(job.websiteUrl);
  if (!site) return fail("website_closed");
  const visitor = createVisitor({ ...deps.visits, site, requests: visitorRequests });
  const openRobots = (from: URL) => visitor.open(new URL("/robots.txt", from).href, "robots");

  let start = new URL("/", job.websiteUrl);
  let robots = await openRobots(start);
  if (!robots.ok && robots.silent && start.protocol === "https:") {
    // We always save https, but some websites only have http.
    const http = new URL(start.href.replace("https:", "http:"));
    const answer = await openRobots(http);
    if (answer.ok || !answer.silent) {
      start = http;
      robots = answer;
    }
  }
  if (!robots.ok && robots.reason === "other_site") return fail("other_site", robots.host);
  let rules = rulesFrom(robots);
  if (!rules) return closed();

  let home = start;
  let homePage: Awaited<ReturnType<typeof readHtml>> | undefined;
  let bytes = 0;
  if (rules.allows(start)) {
    const opened = await visitor.open(start.href, "page");
    if (opened.ok) {
      home = opened.url;
      // "x.in" can lead to "www.x.in", which has rules of its own.
      if (home.origin !== (robots.ok ? robots.url : start).origin) {
        rules = rulesFrom(await openRobots(home));
        if (!rules) return closed();
      }
      if (rules.allows(home)) {
        bytes = opened.body.byteLength;
        homePage = await readHtml(opened.body);
      }
    } else if (opened.reason === "other_site") return fail("other_site", opened.host);
    else if (opened.retry) return closed();
    // A home page that is too big doesn't stop us from reading the others.
    else if (opened.reason !== "too_big") return fail("website_closed");
  }

  const { allows } = rules;

  const pages = new Map<string, URL>();
  const add = (href: string, from: string | URL = home) => {
    const url = pages.size < maxPages ? pageAddress(href, from, home) : undefined;
    if (url && !pages.has(pageKey(url))) pages.set(pageKey(url), url);
  };
  add("/");

  // The list grows while we walk it: a sitemap can point to other sitemaps.
  const sitemaps = new Set(rules.sitemaps);
  const usual = new URL("/sitemap.xml", home);
  if (allows(usual)) sitemaps.add(usual.href);
  let opened = 0;
  for (const address of sitemaps) {
    if (opened++ === maxSitemaps) break;
    const sitemap = await visitor.open(address, "sitemap");
    if (!sitemap.ok) {
      // Without the list we could learn one page and call it done. No requests left isn't its fault.
      if (sitemap.retry && !last && visitor.left > 0) throw new TryAgain();
      continue;
    }
    const xml = new TextDecoder().decode(sitemap.body);
    const found = sitemapAddresses(xml, maxPages);
    if (xml.includes("<sitemapindex")) {
      // Lists of pages first: a shop's thousands of products would leave no room for them.
      const isPages = (child: string) => Number(child.includes("page"));
      found.sort((a, b) => isPages(b) - isPages(a));
      for (const child of found.slice(0, maxSitemaps)) sitemaps.add(child);
    } else for (const href of found) add(href);
  }

  if (pages.size <= 1 && homePage) {
    const addLinks = (page: typeof homePage, address: URL) => {
      const from = URL.canParse(page.base ?? "", address)
        ? new URL(page.base ?? "", address)
        : address;
      for (const href of page.links) add(href, from);
    };
    addLinks(homePage, home);
    const follow = [...pages.values()].slice(1).filter(allows).slice(0, maxFollowed);
    for (const url of follow) {
      if (visitor.left === 0 || bytes > maxFollowedBytes) break;
      const page = await visitor.open(url.href, "page");
      if (!page.ok) continue;
      bytes += page.body.byteLength;
      addLinks(await readHtml(page.body), page.url);
    }
  }
  // Shopify's own policy pages are in no list, and hold the most-asked answers.
  if (homePage?.shopify) for (const name of shopifyPolicies) add(`/policies/${name}`);

  const ranked = [...pages.values()]
    .map((url) => ({
      url: url.href,
      priority: pageKey(url) === "" ? 100 : priority(url),
      blocked: !allows(url),
    }))
    .sort((a, b) => b.priority - a.priority);
  const open = ranked.filter((page) => !page.blocked);
  if (open.length === 0) return fail("blocked");

  const name = businessName(homePage?.title ?? "", site);
  if (name) await store.nameBusiness({ botId: job.botId, name });

  const blocked = ranked.filter((page) => page.blocked).slice(0, maxBlocked);
  const sources = await store.addSources({ jobId, pages: [...open, ...blocked] });
  const messages = sources.map(({ sourceId }, index) => ({
    body: { type: "page", jobId, sourceId } satisfies LearnMessage,
    delaySeconds: index, // a learned page takes 2 visits: the rules and the page
  }));
  try {
    for (let i = 0; i < messages.length; i += batchSize) {
      await deps.queue.sendBatch(messages.slice(i, i + batchSize));
    }
  } catch (error) {
    if (!last) throw error;
    // Four refusals in a row: the day's free queue limit is used up.
    return fail("daily_limit");
  }
  return "queued";
}
