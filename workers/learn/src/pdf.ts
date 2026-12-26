import { DailyLimitError, embedModel } from "@bellreply/ai/index";
import { chunkText, textToEmbed } from "@bellreply/shared/chunks";
import { pageText } from "@bellreply/shared/page-text";
import type { PdfReason } from "@bellreply/shared/schemas/learning";
import type { Deps } from "./deps";
import { withoutNotes } from "./notes";
import { hasEnoughWords } from "./page";

// shortcut: a longer PDF is cut here, to keep the work of one message small. About 40,000 tokens, or 50 full
// pages. How much CPU time that takes on Cloudflare isn't measured yet. Read it in several messages if owners
// need more. The screen says that it was cut.
const maxLetters = 200_000;
const maxChunks = 100;

const letters = (bytes: ArrayBuffer, start: number, end?: number) =>
  new TextDecoder("latin1").decode(bytes.slice(start, end));

/** Some programs put an empty line or a byte order mark before it. */
const isPdf = (bytes: ArrayBuffer) =>
  /^(?:\s|\0|\u00ef\u00bb\u00bf)*%PDF-/.test(letters(bytes, 0, 1024));

/** Also true for a PDF that only can't be printed, so it explains a failure and never causes one. */
const isLocked = (bytes: ArrayBuffer) => {
  const part = 1024 * 1024; // not all at once: as letters a file takes up more memory
  for (let at = 0; at < bytes.byteLength; at += part) {
    if (letters(bytes, at, at + part + 8).includes("/Encrypt")) return true;
  }
  return false;
};

/** Cloudflare puts our file name and the page numbers between the texts. They aren't the owner's words. */
const withoutPageNumbers = (markdown: string) =>
  markdown.replace(/^#{1,6} (?:file\.pdf|Contents|Page \d+)[ \t]*$/gm, "");

/** Learns one PDF that the owner uploaded, and then deletes its file. Safe to run twice. */
export async function pdf(sourceId: string, last: boolean, deps: Deps): Promise<string> {
  const found = await deps.store.getPdf({ sourceId });
  // Removed, or finished: this message came twice.
  if (!found?.fileKey || found.isLearned) return "ignored";
  const { fileKey, title } = found;
  const result = await learn({ sourceId, fileKey, title }, last, deps);
  await dropFile(sourceId, fileKey, deps);
  return result;
}

/**
 * Deletes the file when nothing needs it any more. The database decides that, in learn_pdf and fail_pdf, and has
 * its name on the list of files to remove. So a failure here loses nothing, and must not teach the PDF again.
 */
async function dropFile(sourceId: string, fileKey: string, { store, files }: Deps) {
  try {
    if ((await store.getPdf({ sourceId }))?.fileKey) return; // a new try needs it
    await files.remove([fileKey]).catch(() => files.remove([fileKey]));
  } catch (error) {
    const { name, code } = error as { name?: string; code?: string };
    console.warn({ event: "file_not_removed", sourceId, name, code });
  }
}

async function learn(
  { sourceId, fileKey, title }: { sourceId: string; fileKey: string; title: string },
  last: boolean,
  deps: Deps,
): Promise<string> {
  const { store, ai, files } = deps;
  const fail = (reason: PdfReason) => failPdf(sourceId, reason, deps);

  const bytes = await files.open(fileKey);
  // Another message may have finished it since we looked. Then the database keeps what that one said.
  if (!bytes) return fail("not_uploaded");
  if (!isPdf(bytes)) return fail("not_a_pdf");

  try {
    let markdown: string;
    try {
      const file = { name: "file.pdf", type: "application/pdf", bytes };
      markdown = await ai.toMarkdown(file);
    } catch (error) {
      if (error instanceof DailyLimitError) throw error;
      // The reader doesn't say whether it can't read this file, or has a bad day itself.
      if (last) return fail(isLocked(bytes) ? "locked" : "unreadable");
      throw error;
    }
    const text = pageText(withoutPageNumbers(markdown.slice(0, maxLetters)));
    if (!hasEnoughWords(text)) return fail(isLocked(bytes) ? "locked" : "no_text");
    // A PDF can come from somebody else, such as a supplier. Its name goes into the pieces too.
    const checked = await withoutNotes(sourceId, [title, text], ai);
    const [cleanTitle, cleanText] = checked.texts;
    if (!hasEnoughWords(cleanText)) return fail("no_text");

    const all = chunkText(cleanText);
    const isCut = markdown.length > maxLetters || checked.isCut || all.length > maxChunks;
    // Many PDFs have no headings, and the name often says what it is: "Price list".
    const chunks = all
      .slice(0, maxChunks)
      .map((chunk) => ({ ...chunk, heading: chunk.heading ?? (cleanTitle || null) }));
    const embeddings = await ai.embed(chunks.map(textToEmbed));
    const isSaved = await store.learnPdf({
      sourceId,
      reason: isCut ? "cut_short" : null,
      embeddingModel: embedModel,
      chunks: chunks.map((chunk, index) => {
        const embedding = embeddings[index];
        if (!embedding) throw new Error("An embedding is missing");
        return { ...chunk, embedding };
      }),
      leftOut: checked.notes,
    });
    return isSaved ? "learned" : "ignored";
  } catch (error) {
    if (error instanceof DailyLimitError) return fail("daily_limit");
    throw error;
  }
}

/** The owner sees why. */
export async function failPdf(
  sourceId: string,
  reason: PdfReason,
  { store }: Deps,
): Promise<string> {
  return (await store.failPdf({ sourceId, reason })) ? reason : "ignored";
}
