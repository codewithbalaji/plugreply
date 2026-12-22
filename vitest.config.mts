import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      "workers/chat-api",
      "apps/dashboard/worker",
      { test: { name: "shared", include: ["packages/shared/src/**/*.test.ts"] } },
      { test: { name: "ui", include: ["packages/ui/src/**/*.test.ts"] } },
      {
        plugins: [react()],
        test: {
          name: "dashboard",
          include: ["apps/dashboard/app/**/*.test.tsx"],
          environment: "jsdom",
          globals: true, // lets Testing Library clean the page after each test
        },
      },
    ],
  },
});
