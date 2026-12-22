import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

export default {
  // Serve pages made at build time from the static files, without starting Next.js.
  // shortcut: pages can't refresh between deploys, switch to the R2 cache if one needs to
  ...defineCloudflareConfig({
    incrementalCache: staticAssetsIncrementalCache,
    enableCacheInterception: true,
  }),
  buildCommand: "pnpm exec next build", // "pnpm build" would call OpenNext again
};
