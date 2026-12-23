import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        // Made up. The tests look for these words in our log lines.
        bindings: {
          SUPABASE_SECRET_KEY: "made-up-database-key",
          SESSION_SIGNING_KEY: "fakefakefakefakefakefakefakefakefakefakefak=",
          TURNSTILE_SECRET_KEY: "made-up-human-key-key",
        },
      },
    }),
  ],
  test: { name: "chat-api" },
});
