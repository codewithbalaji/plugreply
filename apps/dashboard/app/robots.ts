import type { MetadataRoute } from "next";
import { site } from "../lib/site-pages";

/**
 * Nothing is blocked here, also not /app: Google must open a page to read its "noindex" (worker/security.ts).
 * Cloudflare puts its own lines about AI training above ours.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${site}/sitemap.xml` };
}
