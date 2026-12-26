import { defineConfig, devices } from "@playwright/test";

// Needs the local Supabase (pnpm stack:start:files), a dashboard build made with its settings, and its secret key in
// apps/dashboard/.env.local, workers/learn/.dev.vars and workers/chat-api/.dev.vars. .github/actions/browser-stack
// does all three.
export default defineConfig({
  testDir: ".",
  // Needs a WordPress, which only its own workflow makes.
  testIgnore: process.env.WORDPRESS_URL ? [] : "woocommerce.spec.ts",
  outputDir: "results",
  forbidOnly: !!process.env.CI,
  workers: 1, // the small computer that GitHub gives a private repo is too slow for two
  timeout: 180_000, // checking a few screens takes over 90 s on the small computer that CI gives a private repo
  reporter: "list",
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: devices["Desktop Chrome"] },
    { name: "phone", use: { ...devices["iPhone 14"], viewport: { width: 390, height: 844 } } }, // WebKit
  ],
  webServer: [
    {
      command: "pnpm --filter @bellreply/dashboard preview:start", // with the learning worker
      url: "http://localhost:3000/theme.js",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: "pnpm --filter @bellreply/chat-api dev",
      url: "http://localhost:8787/api/v1/health",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: "node ../evals/store/serve.mjs", // the made-up business, kaveri-crafts.example
      url: "http://127.0.0.1:8799/robots.txt",
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "node dodo.mjs", // the stand-in for Dodo, where owners pay
      url: "http://127.0.0.1:8798/",
      reuseExistingServer: !process.env.CI,
    },
  ],
});
