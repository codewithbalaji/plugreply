import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      "workers/chat-api",
      "workers/learn",
      "apps/dashboard/worker",
      { test: { name: "shared", include: ["packages/shared/src/**/*.test.ts"] } },
      { test: { name: "db", include: ["packages/db/src/**/*.test.ts"] } },
      { test: { name: "ai", include: ["packages/ai/src/**/*.test.ts"] } },
      { test: { name: "evals", include: ["evals/*.test.ts"] } },
      { test: { name: "scripts", include: ["scripts/*.test.mjs"] } },
      { test: { name: "ui", include: ["packages/ui/src/**/*.test.ts"] } },
      {
        oxc: { jsx: { runtime: "automatic", importSource: "preact" } },
        test: {
          name: "widget",
          include: ["apps/widget/**/*.test.{ts,tsx}"],
          environment: "jsdom",
          globals: true, // lets Testing Library clean the page after each test
        },
      },
      {
        plugins: [react()],
        test: {
          name: "dashboard",
          include: [
            "apps/dashboard/{app,components,lib}/**/*.test.{ts,tsx}",
            "packages/ui/src/**/*.test.tsx",
          ],
          environment: "jsdom",
          env: {
            NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54621",
            NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
            NEXT_PUBLIC_TURNSTILE_SITE_KEY: "1x00000000000000000000AA",
            NEXT_PUBLIC_CHAT_URL: "https://chat.test",
            NEXT_PUBLIC_DELETING: "on",
          },
          globals: true, // lets Testing Library clean the page after each test
        },
      },
    ],
  },
});
