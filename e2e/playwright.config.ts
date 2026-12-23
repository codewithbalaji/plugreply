import { defineConfig, devices } from "@playwright/test";

// Needs the local Supabase (pnpm stack:start:files), a dashboard build made with its settings, and its secret key in
// apps/dashboard/.env.local and workers/learn/.dev.vars. CI does all three.
export default defineConfig({
  testDir: ".",
  outputDir: "results",
  forbidOnly: !!process.env.CI,
  workers: 2,
  timeout: 90_000, // checking every screen takes about 30 s on CI's small machines
  reporter: "list",
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: devices["Desktop Chrome"] },
    { name: "phone", use: { ...devices["iPhone 14"], viewport: { width: 390, height: 844 } } }, // WebKit
  ],
  webServer: [
    {
      command: "pnpm --filter @plugreply/dashboard preview:start", // with the learning worker
      url: "http://localhost:3000/theme.js",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: "node ../evals/store/serve.mjs", // the made-up business, kaveri-crafts.example
      url: "http://127.0.0.1:8799/robots.txt",
      reuseExistingServer: !process.env.CI,
    },
  ],
});
