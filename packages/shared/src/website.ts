/**
 * The host of a website address someone typed, or undefined when it isn't one.
 * "http://www.Yourbusiness.in/about" gives "www.yourbusiness.in".
 */
export function websiteHost(typed: string): string | undefined {
  const text = typed.trim();
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return;
  }
  if (!["http:", "https:"].includes(url.protocol)) return;
  if (url.port || url.username || url.password) return; // "priya@gmail.com" is an email
  // Needs a real ending, which also refuses localhost, IP addresses and "www.yourbusiness".
  const bare = url.hostname.replace(/^www\./, "");
  if (!/^([a-z0-9-]+\.)+([a-z]{2,}|xn--[a-z0-9-]+)$/.test(bare)) return;
  if (/\.(localhost|local|internal)$/.test(url.hostname) || url.hostname.length > 253) return;
  return url.hostname;
}

/** Websites that our chat button can't be put on, and the words for their owners. */
export const noButton = {
  google_site:
    "Our chat button doesn't work on websites made with Google Sites. You need another website for your bot.",
  free_wix:
    "Our chat button doesn't work on free Wix websites. To use it, connect your own web address in Wix. That needs a paid Wix plan.",
};

/** Every business there shares one address, or has a free one that takes no code of others. */
export function noButtonPlace(host: string): keyof typeof noButton | undefined {
  if (/^(www\.)?sites\.google\.com$/.test(host)) return "google_site";
  if (/\.(wixsite\.com|wixstudio\.(io|com))$/.test(host)) return "free_wix";
}
