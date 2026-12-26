import type { MetadataRoute } from "next";
import { site, sitePages } from "../lib/site-pages";

export default function sitemap(): MetadataRoute.Sitemap {
  return Object.entries(sitePages).map(([path, lastModified]) => ({
    url: new URL(path, site).href,
    lastModified,
  }));
}
