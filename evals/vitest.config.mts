import { defineConfig } from "vitest/config";

// Only for `pnpm evals`: `pnpm test` doesn't look here.
export default defineConfig({
  test: {
    root: import.meta.dirname,
    include: ["*.eval.ts"],
    testTimeout: 600_000,
    disableConsoleIntercept: true,
  },
});
