import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { limits } from "./limits";

test("the bucket for logos is closed, and refuses what the server refuses", () => {
  const config = readFileSync(new URL("../../db/supabase/config.jsonc", import.meta.url), "utf8");
  const bucket = config.match(/"logos": (\{[^}]*\})/)?.[1] ?? "";
  expect(JSON.parse(bucket)).toEqual({
    public: false,
    file_size_limit: `${limits.logoBytes / 1024}KiB`,
    allowed_mime_types: ["image/png"],
  });
});
