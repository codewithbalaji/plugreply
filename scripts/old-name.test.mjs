import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { inLines } from "./addresses.mjs";

/**
 * Until December 2026 we had another name, and Balaji doesn't want to see it anywhere. This test knows each place
 * where it may still stand, and why. A new one is an error: write BellReply. A place where it is gone is one too:
 * take its line out here, so the list only gets shorter.
 */
const oldName = /plug(?:<[^>]*>|[\s_-])*reply/gi; // also with tags in the middle: the word in two colours

/** The past. Nobody rewrites what was decided and done under the old name, and it never goes. */
const past = [
  /^plans\/(?!landing-page\.md$|sign-up-and-welcome\.md$)/, // finished plans, and the plan of the new name
  /^docs\/decisions\//,
  /^docs\/beta-log\.md$/,
  /^design\/explorations\//, // drafts of the first logo
];

/** For ever: what is written there can't change any more. `count` is how often the old name stands in it. */
const always = {
  // Comments in a migration that has already run. A new database is made from the same files.
  "packages/db/supabase/migrations/20261229060000_welcome.sql": 2,
  // Websites may have rules for our page reader's old name, and we still obey them.
  "workers/learn/src/robots.ts": 1,
  "workers/learn/test/robots.test.ts": 2,
};

/** Until the last step in docs/bellreply.md, when no website has the old line any more. */
const untilTheLastStep = {
  // The old addresses go on answering, and a deploy without them is refused.
  "apps/dashboard/wrangler.jsonc": 2,
  "workers/chat-api/wrangler.jsonc": 2,
  "scripts/addresses.mjs": 2,
  // A button from before the new name and a new one on the same page see each other. A closed chat stays closed.
  "apps/widget/loader/main.ts": 4,
  "apps/widget/loader/main.test.ts": 7,
  // A visitor's chat from before the new name goes on.
  "apps/widget/window/memory.ts": 1,
  "apps/widget/window/main.test.tsx": 1,
  // The clicks at Cloudflare, Supabase and the others name what is renamed.
  "docs/bellreply.md": 22,
};

const places = { ...always, ...(Object.keys(inLines).length > 0 && untilTheLastStep) };

test("nobody finds our old name, but where it has to stay", () => {
  const root = new URL("..", import.meta.url);
  const files = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" })
    .split("\0")
    .filter((file) => file && !past.some((pattern) => pattern.test(file)));
  const found = {};
  for (const file of files) {
    let bytes;
    try {
      bytes = readFileSync(new URL(encodeURI(file), root));
    } catch {
      continue; // deleted, but not committed yet
    }
    const text = bytes.subarray(0, 8000).includes(0) ? "" : bytes.toString("utf8");
    const hits = [...`${file}\n${text}`.matchAll(oldName)].length;
    if (hits > 0) found[file] = hits;
  }
  expect(found).toEqual(places);
});
