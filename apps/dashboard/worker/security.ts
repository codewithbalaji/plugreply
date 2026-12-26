import { sitePages } from "../lib/site-pages";

/**
 * May Google show this page? Only a page in our list, only on production, and only after Balaji's yes: OPEN_TO_GOOGLE
 * in wrangler.jsonc. A setting that is missing or written in another way means no.
 */
export function isOpenToGoogle(url: string, env: { APP_ENV?: string; OPEN_TO_GOOGLE?: string }) {
  if (env.APP_ENV !== "prod" || env.OPEN_TO_GOOGLE !== "yes") return false;
  const { pathname, searchParams } = new URL(url);
  // _rsc: Next.js loads the data of a page, not the page.
  return Object.hasOwn(sitePages, pathname) && !searchParams.has("_rsc");
}

/**
 * Adds the safety headers from docs/05 to everything Next.js answers.
 * Next.js puts small inline scripts in its ready-made pages; each one gets a one-time code here.
 * Every inline script in the page is trusted, so owner or visitor text must never be put in a page on the server.
 */
export function secure(
  response: Response,
  supabaseUrl: string,
  chatUrl: string,
  openToGoogle: boolean,
): Response {
  const nonce = crypto.randomUUID();
  const supabase = new URL(supabaseUrl).origin;
  const chat = new URL(chatUrl).origin;
  const secured = new Response(response.body, response);
  const { headers } = secured;

  headers.set(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      `script-src 'self' 'nonce-${nonce}' https://challenges.cloudflare.com`,
      // The list of stolen passwords: lib/password.ts sends it 5 letters of a scrambled one
      `connect-src 'self' ${supabase} https://api.pwnedpasswords.com`,
      "style-src 'self' 'unsafe-inline'", // Next.js sets a style on its images
      `img-src 'self' ${chat}/logo/`, // the bot's logo, from where visitors get it
      // Turnstile, and the chat window for "Try your bot"
      `frame-src https://challenges.cloudflare.com ${chat}/w/`,
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; "),
  );
  headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");

  if (!openToGoogle) headers.set("X-Robots-Tag", "noindex");

  if (!headers.get("Content-Type")?.startsWith("text/html")) return secured;

  // A saved page keeps its old code, which a new header would block. So pages are always sent in full.
  headers.set("Cache-Control", "private, no-cache");
  headers.delete("ETag");
  headers.delete("Last-Modified");
  return new HTMLRewriter()
    .on("script:not([src])", { element: (script) => void script.setAttribute("nonce", nonce) })
    .transform(secured);
}

/** Never let Next.js answer "you already have this page", for the same reason. */
export function askForFullPage(request: Request): Request {
  const full = new Request(request);
  full.headers.delete("If-None-Match");
  full.headers.delete("If-Modified-Since");
  return full;
}
