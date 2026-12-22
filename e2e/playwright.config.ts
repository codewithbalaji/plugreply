import { defineConfig, devices } from "@playwright/test";

// Needs the local Supabase (pnpm stack:start) and a dashboard build made with its settings. CI does both.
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
  webServer: {
    command:
      "pnpm --filter @plugreply/dashboard exec opennextjs-cloudflare preview --env local --port 3000",
    url: "http://localhost:3000/theme.js",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
