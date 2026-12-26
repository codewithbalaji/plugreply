import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import {
  type Browser,
  type BrowserContext,
  expect,
  type FrameLocator,
  type Page,
  test,
} from "@playwright/test";

const mail = "http://127.0.0.1:54624/api/v1";
const supabase = "http://127.0.0.1:54621";
const apikey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

// docs/01, "Words used in the product": owners never see these.
const neverShow =
  /\b(stores?|shops?|shoppers?|knowledge base|training data|chunks?|crawl\w*|index\w*|embed\w*|snippet|tokens?|credits|quer(y|ies)|domains?|allow-list|origins?|fallback|tenant|api key|conversations?|leads?|faqs?|insights|csv|re-?learn\w*|log ?(?:in|out))\b/i;

/** A new address each time, so tests never share an owner. */
export const newEmail = () => `owner-${crypto.randomUUID()}@example.com`;

/** Every email to this address in the local test mailbox, the newest first. */
export async function mails(email: string): Promise<string[]> {
  const found = await fetch(`${mail}/search?query=${encodeURIComponent(`to:${email}`)}`);
  const { messages } = (await found.json()) as { messages: { ID: string }[] };
  return Promise.all(
    messages.map(async ({ ID }) => (await (await fetch(`${mail}/message/${ID}`)).json()).HTML),
  );
}

/** The newest link that signs in or opens the password screen. After an `old` one: waits for the next. */
export async function linkFor(email: string, old?: string): Promise<string> {
  let link: string | undefined;
  await expect(async () => {
    const links = (await mails(email)).map(
      (html) => html.match(/href="([^"]+token_hash[^"]+)"/)?.[1],
    );
    link = links.find(Boolean);
    expect(link).toBeTruthy();
    expect(link).not.toBe(old);
  }).toPass({ timeout: 15_000 });
  return link ?? "";
}

/**
 * Calls Supabase's sign-in server directly, as anybody can, without our screens. Every call has the human check, which
 * always passes here. `token`: the sign-in of a user.
 */
export async function auth(
  path: string,
  body: object,
  { method = "POST", token }: { method?: string; token?: string } = {},
) {
  const response = await fetch(`${supabase}/auth/v1/${path}`, {
    method,
    headers: {
      apikey,
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body:
      method === "GET"
        ? undefined
        : JSON.stringify({
            ...body,
            gotrue_meta_security: { captcha_token: "XXXX.DUMMY.TOKEN.XXXX" },
          }),
  });
  return { status: response.status, body: await response.json() };
}

/** Signs in with a password, without our screens. */
export const withPassword = (email: string, password: string) =>
  auth("token?grant_type=password", { email, password });

/** Taps a button again until the page goes on: the human check needs a moment, and until then the screen says so. */
export async function pressUntil(page: Page, name: string, goesOn: () => Promise<void>) {
  await expect(async () => {
    const button = page.getByRole("button", { name, exact: true });
    await button.click({ timeout: 2000 }).catch(() => {}); // gone: then the page went on after all
    await goesOn();
  }).toPass({ timeout: 30_000 });
}

/** The picture that is being taken of a page right now. */
const taking = new WeakMap<Page, object>();

/**
 * Takes a picture, and tells watchForBlocked about it. In WebKit, Playwright first puts `<style>body {}</style>` into
 * every frame and takes it out again, to make the browser draw. No option stops that. Our pages allow it, but the
 * chat window's safety rules refuse it: one message for each picture, about nothing that we made.
 */
export async function picture(page: Page, options?: Parameters<Page["screenshot"]>[0]) {
  taking.set(page, {});
  try {
    await page.screenshot(options);
  } finally {
    taking.delete(page);
  }
}

/**
 * Switches the device to light or dark and waits until the page follows.
 * WebKit without a screen sometimes stops drawing for a while (6 of 360 tries), and it tells a page about the
 * switch only when it draws. Taking a picture makes it draw. A page that never follows still fails.
 */
export async function switchTo(page: Page, scheme: "light" | "dark") {
  await page.emulateMedia({ colorScheme: scheme });
  await expect(async () => {
    await picture(page);
    await expect(page.locator("html")).toHaveAttribute("data-theme", scheme, { timeout: 1000 });
  }).toPass({ timeout: 30_000 });
}

/** Checks one screen in light and dark: security header there, nothing blocked, accessible. Keeps a picture of each. */
export async function checkScreen(page: Page, name: string, project: string) {
  for (const scheme of ["light", "dark"] as const) {
    await switchTo(page, scheme);
    const { violations } = await new AxeBuilder({ page }).exclude("iframe").analyze();
    const bad = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(sideways, "the page scrolls sideways").toBe(false);
    // These lists hold the pages, PDFs and answers of the owner, which may use any word.
    const words = await page.evaluate(() => {
      // biome-ignore lint/performance/useDomNodeTextContent: only the words that show
      let text = document.body.innerText;
      for (const item of document.querySelectorAll<HTMLElement>("[data-owner-words] li")) {
        // biome-ignore lint/performance/useDomNodeTextContent: only the words that show
        text = text.replace(item.innerText, "");
      }
      // The name of a button in Shopify, and two lines of the list "Kind of business".
      return text.replace(/Online Store|Online shop|Shop or showroom/g, "");
    });
    expect(words).not.toMatch(neverShow);
    await picture(page, {
      path: `e2e/screens/${project}-${name}-${scheme}.png`,
      fullPage: true,
    });
  }
}

/** Fails the test when the security header blocks something or a script breaks. Call it before opening pages. */
export function watchForBlocked(page: Page) {
  const problems: string[] = [];
  /** The last picture for which a chat window refused Playwright's own style. A second refusal is ours. */
  const refused = new Map<string, object>();
  page.on("console", (message) => {
    const text = message.text();
    if (!/Content Security Policy/i.test(text)) return;
    const { url } = message.location();
    const now = taking.get(page);
    const isWindow = URL.parse(url)?.pathname.startsWith("/w/");
    if (
      now &&
      isWindow &&
      /^Refused to apply a stylesheet /.test(text) &&
      refused.get(url) !== now
    ) {
      refused.set(url, now);
      return;
    }
    problems.push(text);
  });
  page.on("pageerror", (error) => problems.push(String(error)));
  return () => expect(problems).toEqual([]);
}

let windows: { testId: string; open: BrowserContext[] } = { testId: "", open: [] };

/**
 * A page in a browser of its own. The first one of a test closes those of the test before: Playwright keeps them until
 * the end of the run, and some 35 owners' screens, all asking for news, filled the memory of CI's small computer.
 */
export async function ownBrowser(browser: Browser) {
  const { testId } = test.info();
  if (windows.testId !== testId) {
    const before = windows.open;
    windows = { testId, open: [] };
    await Promise.all(before.map((context) => context.close()));
  }
  const context = await browser.newContext();
  windows.open.push(context);
  return context.newPage();
}

/** Somebody new, signed in through the email link in their own browser. The human check has its own test. */
export async function signedUp(browser: Browser, email = newEmail()) {
  expect((await auth("otp", { email })).status).toBe(200);
  const page = await ownBrowser(browser);
  await page.goto(await linkFor(email));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/signin\/password$/, { timeout: 15_000 });
  await page.getByRole("link", { name: "Not now, I'll use a link" }).click();
  await expect(page).toHaveURL(/\/app\/welcome$/, { timeout: 15_000 });
  return page;
}

/** A new owner who is through the welcome page, without a website yet: the first setup screen is empty. */
export async function newOwner(browser: Browser, email = newEmail()) {
  const page = await signedUp(browser, email);
  await page.getByRole("checkbox", { name: "I don't have one yet" }).check();
  await acceptTerms(page).check();
  await page.getByRole("button", { name: "Go on" }).click();
  await expect(page).toHaveURL(/\/app\/setup$/, { timeout: 15_000 });
  return page;
}

export const acceptTerms = (page: Page) =>
  page.getByRole("checkbox", { name: "I'm 18 or older and I accept the Terms." });

/** The headers with which our servers call Supabase. CI puts the local secret key in this file. */
function secret() {
  const file = readFileSync("apps/dashboard/.env.local", "utf8");
  const key = /^SUPABASE_SECRET_KEY=(.+)$/m.exec(file)?.[1] ?? "";
  return { apikey: key, Authorization: `Bearer ${key}` };
}

/** A user with a password, made as Balaji does it by hand for an invited owner (docs/production-setup.md, step 11). */
export async function invite(email: string, password: string) {
  const made = await fetch(`${supabase}/auth/v1/admin/users`, {
    method: "POST",
    headers: { ...secret(), "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  expect(made.status).toBe(200);
}

/** A visitor in their own browser. Our button hides its inside from the website, so tests ask for it to stay open. */
export async function visitor(browser: Browser) {
  const page = await ownBrowser(browser);
  await page.addInitScript(() => {
    const attach = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function (init) {
      return attach.call(this, this.localName === "plugreply-chat" ? { mode: "open" } : init);
    };
  });
  return page;
}

/** Opens the chat on a website, as a visitor does. */
export async function openChat(page: Page, welcome = "Hi! How can I help you?") {
  await page.getByRole("button", { name: "Open chat" }).click();
  const chat = page.locator("plugreply-chat iframe").contentFrame();
  await expect(chat.getByText(welcome)).toBeVisible({ timeout: 20_000 });
  return chat;
}

/** Asks in an open chat, and waits for an answer with these words. */
export async function askBot(chat: FrameLocator, question: string, answer: string) {
  await chat.getByLabel("Type your question").fill(question);
  // Exactly: the form for a name and phone has "Send my details".
  await chat.getByRole("button", { name: "Send", exact: true }).click();
  await expect(chat.getByText(answer)).toBeVisible({ timeout: 60_000 });
}

/** What the bot's search finds, asked as our servers do. */
export async function search(botId: string, words: string): Promise<string[]> {
  const response = await fetch(`${supabase}/rest/v1/rpc/match_chunks`, {
    method: "POST",
    headers: { ...secret(), "Content-Type": "application/json" },
    // The fake AI's numbers mean nothing, so only the words count here.
    body: JSON.stringify({
      p_bot_id: botId,
      p_query: words,
      p_embedding: JSON.stringify(Array(1024).fill(0.1)),
    }),
  });
  expect(response.status).toBe(200);
  const found: { content: string; keyword_match: boolean }[] = await response.json();
  return found.filter((piece) => piece.keyword_match).map((piece) => piece.content);
}

/** Asks our own server from inside this owner's page, as a changed browser could. */
export const ask = (page: Page, method: string, path: string, body = {}) =>
  page.evaluate(
    async ([method, path, body]) =>
      (await fetch(path, { method, body: method === "POST" ? body : undefined })).status,
    [method, path, JSON.stringify(body)] as const,
  );

/** "This is my website, or I'm allowed to use it for my bot." */
export const mayUse = (page: Page) => page.getByRole("checkbox", { name: /^This is my website/ });

/** The headers with which this owner's browser calls Supabase. */
async function signedIn(page: Page) {
  const cookies = (await page.context().cookies())
    .filter(({ name }) => /-auth-token(\.\d+)?$/.test(name))
    .sort((a, b) => a.name.localeCompare(b.name));
  const session = cookies
    .map(({ value }) => value)
    .join("")
    .replace("base64-", "");
  const { access_token } = JSON.parse(Buffer.from(session, "base64url").toString());
  return { apikey, Authorization: `Bearer ${access_token}` };
}

/** Calls the Supabase API directly, with the sign-in this owner's browser holds. No PlugReply code in between. */
export async function direct(
  page: Page,
  path: string,
  init: { method?: string; body?: unknown } = {},
) {
  const response = await fetch(`${supabase}/rest/v1/${path}`, {
    method: init.method,
    headers: {
      ...(await signedIn(page)),
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  return { status: response.status, body: await response.json() };
}

/** Runs SQL as the database's own user, for what no owner may do or see. Gives back the rows as text. */
export function sql(statement: string) {
  const database = "postgresql://postgres:postgres@127.0.0.1:54622/postgres";
  const env = { PATH: process.env.PATH }; // PGHOSTADDR and friends would win over the address
  const options = ["-X", "-A", "-t", "-v", "ON_ERROR_STOP=1"];
  return execFileSync("psql", [...options, "-c", statement, database], { env })
    .toString()
    .trim();
}

/** Whether this owner's own sign-in is enough to open, write or delete a file. It never is. */
export async function reachesFile(
  page: Page,
  method: string,
  key: string,
  body?: Buffer,
  bucket = "private-files",
) {
  const response = await fetch(`${supabase}/storage/v1/object/${bucket}/${key}`, {
    method,
    headers: { ...(await signedIn(page)), ...(body && { "Content-Type": "application/pdf" }) },
    body: body && new Uint8Array(body),
  });
  return response.ok;
}
