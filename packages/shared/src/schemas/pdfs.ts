import { z } from "zod";
import { limits } from "../limits";

/** POST /api/uploads/pdf. The file itself goes straight to where files are kept. */
export const pdfRequest = z.strictObject({
  botId: z.uuid(),
  /** The file's name becomes the title, without ".pdf". */
  name: z.string().transform((name) => {
    // The database refuses some of what a file's name may hold: control signs and half an emoji.
    const title = name
      .replace(/\.pdf$/i, "")
      .replace(/\p{Cc}|\p{Cs}/gu, " ")
      .trim();
    return Array.from(title).slice(0, limits.pdfName).join("") || "PDF";
  }),
  size: z
    .int()
    .min(1, "This file is empty.")
    .max(limits.pdfBytes, "This PDF is too big. Choose one of 10 MB or less."),
});

/** `uploadUrl` takes one file, once, for 2 hours. */
export type PdfResponse = { sourceId: string; uploadUrl: string };
