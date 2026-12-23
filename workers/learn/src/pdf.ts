import { DailyLimitError, embedModel } from "@plugreply/ai/index";
import { chunkText, textToEmbed } from "@plugreply/shared/chunks";
import { pageText } from "@plugreply/shared/page-text";
import type { PdfReason } from "@plugreply/shared/schemas/learning";
import type { Deps } from "./deps";
import { hasEnoughWords } from "./page";

// shortcut: a longer PDF is cut here, so one message stays inside the free CPU time. About 40,000 tokens, or
// 50 full pages. Read it in several messages if owners need more. The screen says that it was cut.
const maxLetters = 200_000;
const maxChunks = 100;

const letters = (bytes: ArrayBuffer, start: number, end?: number) =>
  new TextDecoder("latin1").decode(bytes.slice(start, end));

/** Some programs put an empty line or a byte order mark before it. */
const isPdf = (bytes: ArrayBuffer) =>
  /^(?:\s|\0|\u00ef\u00bb\u00bf)*%PDF-/.test(letters(bytes, 0, 1024));

/** Also true for a PDF that only can't be printed, so it explains a failure and never causes one. */
const isLocked = (bytes: ArrayBuffer) =>
  [letters(bytes, 0, 4096), letters(bytes, -4096)].some((part) => part.includes("/Encrypt"));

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
  if (!bytes) return fail("not_uploaded");
  if (!isPdf(bytes)) {
    await files.remove([found.fileKey]);
    return fail("not_a_pdf");
  }

  try {
    let markdown: string;
    try {
      const file = { name: "file.pdf", type: "application/pdf", bytes };
      markdown = await ai.toMarkdown(file);
    } catch (error) {
      if (error instanceof DailyLimitError) throw error;
      if (isLocked(bytes)) return fail("locked");
      // The reader doesn't say whether the file is damaged or it has a bad day itself.
      if (last) return fail("unreadable");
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
