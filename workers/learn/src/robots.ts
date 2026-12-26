import type { Opened } from "./fetch-page";

/** A path cut at its `*`. With `last` or `exact` (it ended with `$`) the address must stop there. */
type Rule = {
  allow: boolean;
  length: number;
  first: string;
  middle: string[];
  last?: string;
  exact: boolean;
};
type Group = { rules: Rule[]; letters: number };

// The second was our name until December 2026. It stays: who closed a page to us then didn't open it since.
const ourNames = ["bellreplybot", "plugreplybot"];
const maxSize = 500 * 1024; // what the standard (RFC 9309) asks for
// More would use up the CPU time, so then we stay out.
const maxRules = 1000;
const maxLetters = 50_000;

/** The rules, or undefined when we can't know them: then we stay out for now. No file means welcome. */
export function rulesFrom(robots: Opened) {
  if (robots.ok) return readRobots(new TextDecoder().decode(robots.body));
  const isUnknown = robots.retry || ["too_big", "other_site"].includes(robots.reason);
  return isUnknown ? undefined : readRobots("");
}

/** What a website's robots.txt says to us. An empty text allows everything. */
export function readRobots(text: string) {
  const everyone: Group = { rules: [], letters: 0 };
  let ours: Group | undefined; // once we are named, only these count
  const sitemaps: string[] = [];
  let groups = new Set<Group>(); // the ones the next rule belongs to
  let inRules = false;
  for (const line of text.slice(0, maxSize).split(/\r\n|\r|\n/)) {
    const [content = ""] = line.split("#", 1);
    const colon = content.indexOf(":");
    if (colon < 0) continue;
    const field = content.slice(0, colon).trim().toLowerCase();
    const value = content.slice(colon + 1).trim();
    if (field === "sitemap") sitemaps.push(value);
    if (field === "user-agent") {
      if (inRules) groups = new Set(); // a new group starts
      inRules = false;
      const name = value.split("/", 1)[0]?.trim().toLowerCase();
      if (name === "*") groups.add(everyone);
      if (name && ourNames.includes(name)) {
        ours ??= { rules: [], letters: 0 };
        groups.add(ours);
      }
    }
    if (field === "allow" || field === "disallow") {
      inRules = true;
      if (!value) continue; // an empty "Disallow:" closes nothing
      for (const group of groups) {
        group.letters += value.length;
        if (!isTooMuch(group)) group.rules.push(readRule(field === "allow", plain(value)));
      }
    }
  }
  const group = ours ?? everyone;
  const stayOut = text.length > maxSize || isTooMuch(group);
  // The longest rule wins, and Allow wins a tie, so the first match in this order decides.
  const rules = group.rules.sort(
    (a, b) => b.length - a.length || Number(b.allow) - Number(a.allow),
  );
  return {
    sitemaps,
    allows(url: URL): boolean {
      if (stayOut) return false;
      const path = plain(url.pathname + url.search);
      return rules.find((rule) => matches(rule, path))?.allow ?? true;
    },
  };
}

const isTooMuch = (group: Group) => group.rules.length >= maxRules || group.letters > maxLetters;

/** One spelling for "%7Epriya" and "~priya", and for "%2f" and "%2F". */
function plain(path: string): string {
  let text = path;
  try {
    text = decodeURI(path);
  } catch {}
  return text.replace(/%[0-9a-f]{2}/gi, (code) => code.toUpperCase());
}

function readRule(allow: boolean, path: string): Rule {
  const toTheEnd = path.endsWith("$");
  const [first = "", ...middle] = (toTheEnd ? path.slice(0, -1) : path).split("*");
  const exact = toTheEnd && middle.length === 0;
  const last = toTheEnd ? middle.pop() : undefined;
  return { allow, length: path.length, first, middle, last, exact };
}

/** No regular expression: a bad file could make one slow. */
function matches({ first, middle, last, exact }: Rule, path: string): boolean {
  if (exact) return path === first;
  if (!path.startsWith(first)) return false;
  let at = first.length;
  for (const part of middle) {
    const found = path.indexOf(part, at);
    if (found < 0) return false;
    at = found + part.length;
  }
  return last === undefined || (path.length - last.length >= at && path.endsWith(last));
}
