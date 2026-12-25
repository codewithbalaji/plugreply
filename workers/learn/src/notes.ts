import type { NotesAi } from "@plugreply/ai/find-notes";
import { leaveOutNotes } from "@plugreply/shared/page-check";

/** For all parts of one page together. The usual page has one, which takes half a second. */
const longestCheck = 60_000;

/**
 * Takes the notes to a chatbot out of the texts of a page or PDF. When the AI fails, so does this: nothing is
 * learned unchecked. Long texts go in parts, so it makes up to 12 calls.
 */
export async function withoutNotes<Texts extends string[]>(
  sourceId: string,
  texts: readonly [...Texts],
  ai: NotesAi,
) {
  const until = Date.now() + longestCheck;
  const checked = await leaveOutNotes(
    texts,
    async (messages) => (await ai.findNotes({ messages, until })).reply,
  );
  // Only how many: the words are a stranger's or the owner's.
  if (checked.leftOut.length > 0) {
    console.log({ event: "left_out", sourceId, sentences: checked.leftOut.length });
  }
  return checked;
}
