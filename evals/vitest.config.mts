import { defineConfig } from "vitest/config";

// Only for `pnpm evals`. Name what to run: `pnpm evals search.eval` or `pnpm evals answers.eval`.
// The tests of the scoring itself (*.test.ts) run with `pnpm test`.
export default defineConfig({
  test: {
    root: import.meta.dirname,
    include: ["*.eval.ts"],
    testTimeout: 1_800_000,
    disableConsoleIntercept: true,
  },
});
