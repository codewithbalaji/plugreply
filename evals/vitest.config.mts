import { defineConfig } from "vitest/config";

// Only for `pnpm evals`: `pnpm test` doesn't look here. Name what to run: `pnpm evals search`,
// `pnpm evals answers.eval`, or `pnpm evals answers.test`, which is free and needs no database.
export default defineConfig({
  test: {
    root: import.meta.dirname,
    include: ["*.eval.ts", "*.test.ts"],
    testTimeout: 1_800_000,
    disableConsoleIntercept: true,
  },
});
