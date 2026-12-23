import { DailyLimitError, embedModel } from "@plugreply/ai/index";
import { chunkText, textToEmbed } from "@plugreply/shared/chunks";
import { pageText } from "@plugreply/shared/page-text";
import type { PdfReason } from "@plugreply/shared/schemas/learning";
import type { Deps } from "./deps";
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

/** Learns one PDF that the owner uploaded. Safe to run twice. */
export async function pdf(sourceId: string, last: boolean, deps: Deps): Promise<string> {
  const { store, ai, files } = deps;
  const found = await store.getPdf({ sourceId });
  if (!found || found.isLearned) return "ignored"; // removed, or this message came twice
  const fail = (reason: PdfReason) => failPdf(sourceId, reason, deps);

  const bytes = await files.open(found.fileKey);
  // A file that isn't a PDF is gone when this message comes twice, and the owner knows why already.
  if (!bytes) return found.isWaiting ? fail("not_uploaded") : "ignored";
  if (!isPdf(bytes)) {
    const result = await fail("not_a_pdf"); // first, or the next try would find no file and no reason
    await files.remove([found.fileKey]);
    return result;
  }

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

    const all = chunkText(text);
    const isCut = markdown.length > maxLetters || all.length > maxChunks;
    // Many PDFs have no headings, and the name often says what it is: "Price list".
    const chunks = all
      .slice(0, maxChunks)
      .map((chunk) => ({ ...chunk, heading: chunk.heading ?? found.title }));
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
