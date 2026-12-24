/**
 * How a link stands in an answer. The chat window makes links with this, and check-answer.ts looks for
 * them with it. So nothing can be tapped that wasn't checked.
 *
 * An address has only plain letters and signs, and no < > " or *. So "https://दुकान.com" stays text, a
 * "।" or "-க்கு" behind an address isn't part of it, and nothing that nobody sees can hide in one.
 */

/** Bold, [a name](an address), or an address: the parts of a line that are more than letters. */
export const richParts = /(\*\*[^*\n]+\*\*|\[[^[\]\n]+\]\([^()\s]+\)|https:\/\/[!#-)+-;=?-~]+)/;
const plainAddress = /^https:\/\/[!#-)+-;=?-~]+$/;

/** An address without the signs behind it: a full stop there belongs to the sentence. */
export function splitEnd(found: string): [address: string, end: string] {
  const end = /[.,;:!?)\]'-]+$/.exec(found)?.[0] ?? "";
  return [found.slice(0, found.length - end.length), end];
}

/** Undefined when it can't be read, or has a name or password that hides where it goes. */
export function readUrl(address: string): URL | undefined {
  try {
    const url = new URL(address);
    return url.username || url.password ? undefined : url;
  } catch {
    return undefined;
  }
}

/** Where one of the `richParts` leads. Undefined: it isn't a link, and stays letters. */
export function readLink(part: string) {
  const [, name, inBrackets] = /^\[(.+)\]\((.+)\)$/.exec(part) ?? [];
  const [address, end] = inBrackets ? [inBrackets, ""] : splitEnd(part);
  const url = plainAddress.test(address) ? readUrl(address) : undefined;
  return url && { url, name, address, end };
}
