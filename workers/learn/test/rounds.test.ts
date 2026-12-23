import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { discoverMessage, jobId, type Site, setUp, text } from "./fakes";

const host = "priya.example.in";
const slowDown = (seconds = 60) =>
  new Response("", { status: 429, headers: { "retry-after": String(seconds) } });

/** A shop with a home page and 49 others. */
const names = Array.from({ length: 49 }, (_, i) => `/p${i}`);
const shop: Site = {
  [`${host}/`]: text("home"),
  [`${host}/sitemap.xml`]: {
    type: "application/xml",
    body: `<urlset>${names.map((p) => `<url><loc>https://${host}${p}</loc></url>`).join("")}</urlset>`,
  },
};
for (const name of names) shop[host + name] = text(`words of ${name}`);

type World = ReturnType<typeof setUp>;
const learned = (world: World) =>
  [...world.sources.values()].filter((source) => source.status === "learned").length;
/** A page that waits in a run which has its pages. */
const pageWorld = (door?: Parameters<typeof setUp>[1]) => {
  const world = setUp(shop, door);
  world.job.status = "running";
  world.job.total = 3;
  const [one, two] = ["/p1", "/p2", "/p3"].map((path) => world.addSource(`https://${host}${path}`));
  const message = (sourceId = "", round = 0) => ({ type: "page", jobId, sourceId, round });
  return { ...world, one: message(one?.sourceId), two: message(two?.sourceId) };
};

beforeEach(() => {
  for (const level of ["log", "warn"] as const)
    vi.spyOn(console, level).mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

test("a shop that always refuses gets 4 visits, and the run says why it stopped", async () => {
  const world = setUp(shop, { door: () => slowDown() });
  await world.runAll();
  expect(world.internet.visits).toHaveLength(4);
  expect(world.job).toMatchObject({ status: "failed", error: "refused", pausedUntil: null });
  expect(world.clock.seconds).toBe(61 + 121 + 241);
});

test("a shop that closes halfway gets 4 more visits, and what we read stays", async () => {
  const world = setUp(shop, { door: (visit) => (visit > 20 ? slowDown() : undefined) });
  await world.runAll();
  expect(world.internet.visits).toHaveLength(20 + 4);
  expect(world.job).toMatchObject({ status: "failed", error: "refused", done: 17 });
  expect(learned(world)).toBe(17);
});

test("a shop that asks us to wait after every 12 visits is learned completely", async () => {
  let left = 12;
  let openAt = 0;
  const world = setUp(shop, {
    door: (_, seconds) => {
      if (seconds < openAt) return slowDown(openAt - seconds);
      if (left-- > 0) return;
      left = 12;
      openAt = seconds + 60;
      return slowDown();
    },
  });
  await world.runAll();
  expect(world.job).toMatchObject({ status: "done", done: 50, failed: 0, refusals: 0, pauses: 4 });
  expect(learned(world)).toBe(50);
  // Every page once, 3 to find them, and for each wait one refusal and one knock.
  expect(world.internet.visits).toHaveLength(50 + 3 + 4 * 2);
});

test("a shop that refuses the first visit only is learned after one wait", async () => {
  const world = setUp(shop, { door: (visit) => (visit === 1 ? slowDown(200) : undefined) });
  await world.runAll();
  expect(world.job).toMatchObject({ status: "done", done: 50, pauses: 1 });
  expect(world.deps.store.pauseJob).toHaveBeenCalledTimes(1);
});

test("a shop that asks for more than 5 minutes isn't visited again", async () => {
  const world = setUp(shop, { door: () => slowDown(301) });
  await world.runAll();
  expect(world.internet.visits).toHaveLength(1);
  expect(world.job.error).toBe("refused");
});

test("a shop that says no to every page but the home page stops the run after 4", async () => {
  const no: Site = Object.fromEntries(names.map((name) => [host + name, { status: 403 }]));
  const world = setUp({ ...shop, ...no });
  await world.runAll();
  expect(world.internet.visits).toHaveLength(3 + 1 + 4);
  expect(world.job).toMatchObject({ status: "failed", error: "refused", done: 1, failed: 4 });
});

test("4 closed pages near the top don't stop the others from being read in the next run", async () => {
  const closed: Site = Object.fromEntries(
    names.slice(0, 4).map((name) => [host + name, { status: 403 }]),
  );
  const world = setUp({ ...shop, ...closed });
  await world.runAll();
  expect(world.internet.visits).toHaveLength(3 + 1 + 4);
  expect(world.job).toMatchObject({ status: "failed", error: "refused", done: 1, failed: 4 });

  world.nextRun();
  world.internet.visits.length = 0;
  await world.runAll();
  expect(world.internet.visits).toHaveLength(3 + 45 + 4);
  expect(world.job).toMatchObject({ status: "done", done: 45, failed: 4 });
  expect(learned(world)).toBe(46);
});

test("a page that alone asks us to wait goes behind the others, and they are read", async () => {
  const world = setUp({ ...shop, [`${host}/p0`]: () => slowDown() });
  await world.runAll();
  expect(world.job).toMatchObject({ status: "failed", error: "refused", done: 49 });
  expect(world.internet.visits.filter((url) => url.endsWith("/p0"))).toHaveLength(2 + 4); // 2 at first, 4 at the end
});

test("a plain no to 4 lists or links in a row ends the search for pages", async () => {
  const no = { status: 403 };
  const lists = Array.from({ length: 9 }, (_, i) => `Sitemap: https://${host}/list${i}.xml`);
  const closedLists = setUp({
    ...Object.fromEntries(lists.map((_, i) => [`${host}/list${i}.xml`, no])),
    [`${host}/robots.txt`]: { type: "text/plain", body: lists.join("\n") },
    [`${host}/`]: text("home"),
  });
  const links = names.map((name) => `<a href="${name}">x</a>`).join("");
  const closedLinks = setUp({
    ...Object.fromEntries(names.map((name) => [host + name, no])),
    [`${host}/`]: text(links),
  });
  await closedLists.runAll();
  await closedLinks.runAll();
  expect(closedLists.internet.visits).toHaveLength(2 + 4);
  expect(closedLinks.internet.visits).toHaveLength(3 + 4);
  for (const { job } of [closedLists, closedLinks]) {
    expect(job).toMatchObject({ status: "failed", error: "refused" });
  }
});

test("a 503 without a time asks us to wait once the run has its pages, and is a closed website before", async () => {
  const down = () => new Response("", { status: 503 });
  const later = setUp(shop, { door: (visit) => (visit > 8 ? down() : undefined) });
  await later.runAll();
  expect(later.internet.visits).toHaveLength(8 + 4);
  expect(later.job).toMatchObject({ status: "failed", error: "refused", done: 5 });

  const first = setUp(shop, { door: down });
  await first.runAll();
  expect(first.internet.visits).toHaveLength(4);
  expect(first.job).toMatchObject({ error: "website_closed", pauses: 0 });
});

test("an ordinary answer in between means the refusals aren't in a row, a page we may not open doesn't", async () => {
  const site: Site = { ...shop };
  names.forEach((name, i) => {
    if (i % 2 === 0) site[host + name] = { status: 403 };
    else delete site[host + name]; // 404
  });
  const gone = setUp(site);
  await gone.runAll();
  expect(gone.job).toMatchObject({ status: "done", done: 1, skipped: 24, failed: 25 });

  const closed = pageWorld();
  closed.job.refusals = 3;
  await closed.deliver({ ...closed.one, robots: "closed" });
  expect(closed.job).toMatchObject({ skipped: 1, refusals: 3 });
});

test("after a wait, a robots.txt that can't be read lets us visit nothing, and the run is refused", async () => {
  const broken = setUp({ ...shop, [`${host}/robots.txt`]: { status: 500 } });
  broken.addSource(`https://${host}/p1`);
  Object.assign(broken.job, { status: "running", total: 1, pauses: 1, pausedUntil: 0 });
  await broken.runAll({ type: "discover", jobId, round: 1 });
  expect(new Set(broken.internet.visits)).toEqual(new Set([`https://${host}/robots.txt`]));
  expect(broken.internet.visits).toHaveLength(4);
  expect(broken.job).toMatchObject({ status: "failed", error: "refused" });
});

test("two wake-ups at the same moment: one goes on", async () => {
  const world = pageWorld();
  Object.assign(world.job, { pauses: 1, pausedUntil: 0 });
  const wakeUp = { ...discoverMessage, round: 1 };
  await Promise.all([world.deliver(wakeUp), world.deliver(wakeUp)]);
  expect(world.internet.visits).toHaveLength(1);
  expect(world.sent).toHaveLength(3);
});

test("a message of the round before asks for no wake-up when it comes for the first time", async () => {
  const world = pageWorld();
  Object.assign(world.job, { pauses: 1, pausedUntil: 60 });
  expect(await world.deliver(world.one)).toBe("closed");
  expect(world.sent).toEqual([]);
});

test("after a wait we knock at the address the website really uses", async () => {
  const world = setUp({ [`www.${host}/p1`]: text("words") });
  world.addSource(`https://www.${host}/p1`);
  Object.assign(world.job, { status: "running", total: 1, pauses: 1, pausedUntil: 0 });
  await world.deliver({ ...discoverMessage, round: 1 });
  expect(world.internet.visits).toEqual([`https://www.${host}/robots.txt`]);
});

test("two refusals at the same moment start one wait", async () => {
  const world = pageWorld({ door: () => slowDown() });
  await Promise.all([world.deliver(world.one), world.deliver(world.two)]);
  expect(world.internet.visits).toHaveLength(2);
  expect(world.job).toMatchObject({ refusals: 1, pauses: 1, pausedUntil: 60 });
  expect(world.sent).toEqual([{ body: { type: "discover", jobId, round: 1 }, delaySeconds: 61 }]);
});

test("messages of an older round are dropped without a visit, also those without a round", async () => {
  const world = pageWorld();
  world.job.pauses = 1;
  const { round, ...old } = world.one;
  for (const message of [world.one, old, discoverMessage]) {
    expect(await world.deliver(message)).toBe("closed");
  }
  expect(world.internet.requests).toBe(0);
});

test("after a wait: one knock, then only the unread pages, 10 seconds apart", async () => {
  const world = pageWorld();
  await world.deliver(world.one);
  Object.assign(world.job, { pauses: 1, pausedUntil: 0 });
  await world.deliver({ ...discoverMessage, round: 1 });
  expect(world.internet.visits.slice(1)).toEqual([`https://${host}/robots.txt`]);
  expect(world.sent.map((message) => message.delaySeconds)).toEqual([0, 10]);
  expect(world.job.pausedUntil).toBeNull();
});

test("a wake-up that comes twice, too early or too late", async () => {
  const world = pageWorld();
  Object.assign(world.job, { pauses: 1, pausedUntil: 60 });
  const wakeUp = { ...discoverMessage, round: 1 };
  world.clock.seconds = 50;
  await world.deliver(wakeUp);
  expect(world.sent.splice(0)).toEqual([{ body: wakeUp, delaySeconds: 11 }]);
  expect(world.internet.requests).toBe(0);

  world.clock.seconds = 61;
  await world.deliver(wakeUp);
  expect(world.sent.splice(0)).toHaveLength(3);
  await world.deliver(wakeUp);
  expect(world.sent).toEqual([]);

  world.job.pauses = 2; // it waited again meanwhile
  await world.deliver(wakeUp);
  world.job.status = "done";
  await world.deliver({ ...wakeUp, round: 2 });
  expect(world.sent).toEqual([]);
  expect(world.internet.visits).toHaveLength(1);
});

test("the queue fails after the wait has started: the next try asks for the wake-up, without a visit", async () => {
  const world = pageWorld({ door: () => slowDown() });
  world.sendBatch.mockRejectedValueOnce(new Error("lost"));
  expect(await world.deliver(world.one)).toBe("again");
  world.clock.seconds = 10;
  expect(await world.deliver(world.one, 2)).toBe("closed");
  expect(world.sent).toEqual([{ body: { type: "discover", jobId, round: 1 }, delaySeconds: 51 }]);
  expect(world.internet.visits).toHaveLength(1);
  expect(world.job).toMatchObject({ refusals: 1, pauses: 1 });
});

test("the queue keeps failing: the run ends, it doesn't wait for nothing", async () => {
  for (const [attempt, queue] of [
    [4, "learn-pages"],
    [1, "learn-dlq"],
  ] as const) {
    const world = pageWorld();
    Object.assign(world.job, { pauses: 1, pausedUntil: 60 });
    world.sendBatch.mockRejectedValue(new Error("limit"));
    expect(await world.deliver(world.one, attempt, queue)).toBe("closed");
    expect(world.job).toMatchObject({ status: "failed", error: "daily_limit", pausedUntil: null });
  }
});

test("a wake-up that died after it ended the wait goes on with the next try", async () => {
  const world = pageWorld();
  Object.assign(world.job, { pauses: 1, pausedUntil: 0 });
  world.sendBatch.mockRejectedValueOnce(new Error("lost"));
  const wakeUp = { ...discoverMessage, round: 1 };
  expect(await world.deliver(wakeUp)).toBe("again");
  expect(await world.deliver(wakeUp, 2)).toBe("closed");
  expect(world.sent).toHaveLength(3);
});

test("a dead message of an older round doesn't end a run that goes on", async () => {
  const world = pageWorld();
  world.job.pauses = 1;
  for (const message of [discoverMessage, world.one]) {
    expect(await world.deliver(message, 1, "learn-dlq")).toBe("closed");
  }
  expect(world.job).toMatchObject({ status: "running", failed: 0 });
});

test("learned pages: the rules are read once for all of them, and a closed one isn't opened", async () => {
  const world = setUp({
    ...shop,
    [`${host}/robots.txt`]: { type: "text/plain", body: "User-agent: *\nDisallow: /p1$" },
  });
  world.job.status = "running";
  world.job.total = 3;
  const [one, two, other] = [`${host}/p1`, `${host}/p2`, `www.${host}/p3`].map((url) =>
    world.addSource(`https://${url}`, { status: "learned" }),
  );
  await world.deliver(discoverMessage);
  await world.drain();
  expect(one).toMatchObject({ status: "skipped", reason: "blocked" });
  expect(two?.reason).toBeNull();
  // Another address can have other rules, so that page asks for them itself.
  expect(world.internet.visits).toEqual([
    `https://${host}/robots.txt`,
    `https://${host}/p2`,
    `https://www.${host}/robots.txt`,
    `https://www.${host}/p3`,
  ]);
  expect(other?.jobId).toBeNull();
});
