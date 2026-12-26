/** Production's address, also on dev: a page has one true address, and Google sees only production. */
export const site = "https://bellreply.in";

/**
 * The pages that Google may show, once OPEN_TO_GOOGLE says yes (worker/security.ts). Every other page is closed until
 * it is written here. The date is when its words last changed: set it by hand, together with the words.
 */
export const sitePages = {
  "/": "2026-12-26",
  "/pricing": "2026-12-26",
  "/help": "2026-12-26",
  "/privacy": "2026-12-27",
  "/terms": "2026-12-27",
  "/bot": "2026-12-26",
};

const shareImage = {
  url: "/share.png",
  width: 1200,
  height: 630,
  alt: "BellReply. A website chatbot that answers while you're busy",
};

/** What Google and a shared link show. All of it for each page: Next.js doesn't mix openGraph with the layout's. */
export const pageMetadata = (
  path: keyof typeof sitePages | "/signup",
  title: string,
  description: string,
) => ({
  title,
  description,
  alternates: { canonical: path },
  openGraph: {
    type: "website" as const,
    siteName: "BellReply",
    locale: "en_GB",
    url: path,
    title,
    description,
    images: [shareImage],
  },
  twitter: { card: "summary_large_image" as const },
});
