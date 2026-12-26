import type { Bot } from "@bellreply/db/functions";
import type { Settings } from "./env";

/** The owner's websites as a browser names them, each with its www form. The database keeps bare hosts. */
const websites = (bot: Bot) =>
  bot.allowedDomains.flatMap((host) => [`https://${host}`, `https://www.${host}`]);

/** `origin` is one of the owner's websites. The whole address must be the same, so yourshop.in.evil.com isn't. */
export function isAllowed(env: Pick<Settings, "APP_ENV">, bot: Bot, origin: string): boolean {
  if (env.APP_ENV === "local" && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    return true;
  }
  return websites(bot).includes(origin);
}

/** The headers of the chat window's page. Browsers show it only inside the owner's websites, or a try-out in our dashboard. */
export function windowHeaders(env: Settings, bot: Bot, isPreview: boolean) {
  const parents = isPreview ? [env.APP_URL] : websites(bot);
  if (env.APP_ENV === "local") parents.push("http://localhost:*", "http://127.0.0.1:*");
  return {
    "Content-Security-Policy": [
      `frame-ancestors ${parents.join(" ") || "'none'"}`,
      "default-src 'none'",
      "script-src 'self' https://challenges.cloudflare.com",
      "frame-src https://challenges.cloudflare.com",
      "style-src 'self'",
      "img-src 'self' data:",
      "font-src 'self'",
      "connect-src 'self'",
      "base-uri 'none'",
      "form-action 'none'",
    ].join("; "),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin",
    "X-Robots-Tag": "noindex", // Google shows our pages and the owner's, never a chat window
  };
}
