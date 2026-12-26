import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

/**
 * Until December 2026 we had another name, and Balaji doesn't want to see it anywhere. This test knows each place
 * where it may still stand, and why. A new one is an error: write BellReply. A place where it is gone is one too:
 * take its line out here, so the list only gets shorter.
 */
const oldName = /plug(?:<[^>]*>|[\s_-])*reply/gi; // also with tags in the middle: the word in two colours

/** For ever: what is written there can't change any more. `count` is how often the old name stands in it. */
const places = {
  // Comments in a migration that has already run. A new database is made from the same files.
  "packages/db/supabase/migrations/20261229060000_welcome.sql": 2,
  // Websites may have rules for our page reader's old name, and we still obey them.
  "workers/learn/src/robots.ts": 1,
  "workers/learn/test/robots.test.ts": 2,
};

test("nobody finds our old name, but where it has to stay", () => {
  const root = new URL("..", import.meta.url);
  const files = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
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
