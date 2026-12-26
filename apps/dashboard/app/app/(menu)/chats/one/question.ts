import { limits } from "@bellreply/shared/limits";

const email =
  /[^\s@＠]+\s*[@＠]\s*[^\s@＠]+\.\p{L}[\p{L}\p{M}]+|[^\s@＠]+[@＠](?=[^\s@＠]*\p{L})[^\s@＠]*[\p{L}\p{M}\p{N}]/gu;
/** 10 digits or more, or 8 after a +, in any script, with only spaces and signs between them. */
const phone =
  /[+(]*\p{Nd}(?:[^\p{L}\p{N}]{0,5}\p{Nd}){9,}|\+\p{Nd}(?:[^\p{L}\p{N}]{0,5}\p{Nd}){7,}/gu;

/**
 * A visitor's question, ready to be the owner's own. Its answer names it to other visitors ("From: ..."), so phone
 * numbers and emails go. A name can still be in it: the box says so.
 */
export function withoutContact(question: string): string {
  const text = question
    .replace(email, " ")
    .replace(phone, " ")
    .replace(/\s+/gu, " ")
    .replace(/ (?=[.,;:!?।])/g, "")
    .trim();
  // Whole letters only: a Tamil or Hindi one, or an emoji, can be several signs.
  let short = "";
  let length = 0;
  for (const { segment } of new Intl.Segmenter().segment(text)) {
    length += [...segment].length;
    if (length > limits.question) break;
    short += segment;
  }
  return short.trim();
}
