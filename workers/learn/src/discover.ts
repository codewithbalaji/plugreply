import type { JobError, LearnMessage } from "@plugreply/shared/schemas/learning";
import { websiteHost } from "@plugreply/shared/website";
import { listRank, pageAddress, pageKey, priority, sitemapAddresses } from "./addresses";
import { type Deps, TryAgain } from "./deps";
import { createVisitor, type Opened } from "./fetch-page";
import { businessName, readHtml } from "./read-html";
import { rulesFrom } from "./robots";

// Cloudflare's free plan allows 50 requests a run. 25 for the website and DNS, 5 for the
// database, and 20 batches of 100 messages for the biggest plan's 2,000 pages.
const visitorRequests = 25;
const maxPages = 2000;
const maxBlocked = 50;
const maxSitemaps = 10;
const maxFollowed = 20;
const maxFollowedBytes = 4 * 1024 * 1024; // reading links in more than this could use up the CPU time
const batchSize = 100;
const maxRefusals = 4; // in a row, the same as in the database

const shopifyPolicies = ["shipping-policy", "refund-policy", "privacy-policy", "terms-of-service"];

/** Finds the pages of a website and queues one message for each. Safe to run twice. */
export async function discover(
  { jobId, round = 0 }: { jobId: string; round?: number },
  last: boolean,
  deps: Deps,
): Promise<string> {
  const { store } = deps;
  const job = await store.getJob({ jobId });
  if (!job || !["queued", "running"].includes(job.status)) return "ignored";

  const fail = async (error: JobError, detail?: string) => {
    await store.failJob({ jobId, error, detail });
    return error;
  };
  const closed = () => {
    if (!last) throw new TryAgain();
    // After a refusal the address is right: the website still keeps us out.
    return fail(round > 0 ? "refused" : "website_closed");
  };

  const site = websiteHost(job.websiteUrl);
  if (!site) return fail("website_closed");
  const hasPages = job.status === "running";
  const visitor = createVisitor({ ...deps.visits, site, requests: visitorRequests, hasPages });
  const openRobots = (from: URL) => visitor.open(new URL("/robots.txt", from).href, "robots");

  type Found = Awaited<ReturnType<typeof store.addSources>>;
  type Rules = NonNullable<ReturnType<typeof rulesFrom>>;
  /** One message for each page. The rules of `from` are checked here, once for all of them. */
  const send = async (sources: Found, from: URL, { allows }: Rules) => {
    const messages = sources.map(({ sourceId, url }, index) => {
      const page = new URL(url);
      const robots =
        page.origin !== from.origin ? "ask" : allows(page) ? undefined : ("closed" as const);
      return {
        body: { type: "page", jobId, sourceId, round, robots } satisfies LearnMessage,
        // After a wait we go slowly.
        delaySeconds: round > 0 ? index * 10 : index,
      };
    });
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
  };

  if (hasPages) {
    // The pages are known already. One careful knock, and on with the ones that still wait.
    const waiting = await store.addSources({ jobId, pages: [] });
    // Unread pages come first, and they have the address the website really uses.
    const first = waiting[0];
    if (!first) return "ignored";
    const from = new URL(first.url);
    const rules = rulesFrom(await openRobots(from));
    return rules ? send(waiting, from, rules) : closed();
  }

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
    else if (opened.no) return fail("refused");
    else if (opened.retry) return closed();
    // A home page that is too big doesn't stop us from reading the others.
    else if (opened.reason !== "too_big") return fail("website_closed");
  }

  const { allows } = rules;

  const pages = new Map<string, { url: URL; rank?: number }>();
  const add = (href: string, from: string | URL = home, rank?: number) => {
    const url = pages.size < maxPages ? pageAddress(href, from, home) : undefined;
    if (url && !pages.has(pageKey(url))) pages.set(pageKey(url), { url, rank });
  };
  add("/");

  let refusals = 0;
  /** True at the 4th plain "no" in a row. */
  const isRefused = (answer: Opened) => {
    refusals = !answer.ok && answer.no ? refusals + 1 : 0;
    return refusals === maxRefusals;
  };

  // The list grows while we walk it: a sitemap can point to other sitemaps.
  const sitemaps = new Set(rules.sitemaps);
  const usual = new URL("/sitemap.xml", home);
  if (allows(usual)) sitemaps.add(usual.href);
  let opened = 0;
  for (const address of sitemaps) {
    if (opened++ === maxSitemaps) break;
    const sitemap = await visitor.open(address, "sitemap");
    if (isRefused(sitemap)) return fail("refused");
    if (!sitemap.ok) {
      // Without the list we could learn one page and call it done. No requests left isn't its fault.
      if (sitemap.retry && !last && visitor.left > 0) throw new TryAgain();
      continue;
    }
    const xml = new TextDecoder().decode(sitemap.body);
    const found = sitemapAddresses(xml, maxPages);
    if (xml.includes("<sitemapindex")) {
      // Lists of pages first: a shop's thousands of products would leave no room for them.
      const lists = found.filter((child) => URL.canParse(child));
      lists.sort((a, b) => listRank(b) - listRank(a));
      for (const child of lists.slice(0, maxSitemaps)) sitemaps.add(child);
    } else for (const href of found) add(href, home, listRank(address));
  }

  if (pages.size <= 1 && homePage) {
    const addLinks = (page: typeof homePage, address: URL) => {
      const from = URL.canParse(page.base ?? "", address)
        ? new URL(page.base ?? "", address)
        : address;
      for (const href of page.links) add(href, from);
    };
    addLinks(homePage, home);
    const links = [...pages.values()].slice(1).map(({ url }) => url);
    const follow = links.filter(allows).slice(0, maxFollowed);
    for (const url of follow) {
      if (visitor.left === 0 || bytes > maxFollowedBytes) break;
      const page = await visitor.open(url.href, "page");
      if (isRefused(page)) return fail("refused");
      if (!page.ok) continue;
      bytes += page.body.byteLength;
      addLinks(await readHtml(page.body), page.url);
    }
  }
  // Shopify's own policy pages are in no list, and hold the most-asked answers.
  if (homePage?.shopify) for (const name of shopifyPolicies) add(`/policies/${name}`);

  const ranked = [...pages.values()]
    .map(({ url, rank }) => ({
      url: url.href,
      priority: pageKey(url) === "" ? 100 : priority(url, rank),
      blocked: !allows(url),
    }))
    .sort((a, b) => b.priority - a.priority);
  const open = ranked.filter((page) => !page.blocked);
  if (open.length === 0) return fail("blocked");

  const name = businessName(homePage?.title ?? "", site);
  if (name) await store.nameBusiness({ botId: job.botId, name });

  const blocked = ranked.filter((page) => page.blocked).slice(0, maxBlocked);
  const sources = await store.addSources({ jobId, pages: [...open, ...blocked] });
  return send(sources, home, rules);
}
