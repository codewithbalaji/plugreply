import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { termsVersion } from "./yes-words";

/**
 * Every version of the Terms and the print of its page. Owners accepted each one, so add a line and never change one.
 * (Until the welcome page is live nobody has accepted any, so there the only line may still change.)
 */
const versions: Record<string, string> = {
  "2026-12-26": "fb82a411ed1057c9",
  "2026-12-27": "8d4b69e280e49117",
  "2026-12-28": "1387851c667c6ef4",
};

test("other words on the Terms page need a new version", () => {
  const page = new URL("../../../apps/dashboard/app/terms/page.tsx", import.meta.url);
  // Without blanks: where a line breaks doesn't matter.
  const words = readFileSync(page, "utf8").replace(/\s+/g, "");
  const print = createHash("sha256").update(words).digest("hex").slice(0, 16);
  expect(
    versions[termsVersion],
    `The Terms changed: set a new termsVersion in yes-words.ts, and add its line here with "${print}"`,
  ).toBe(print);
});
