import { z } from "zod";
import { limits } from "../limits";

/** POST /api/uploads/pdf. The file itself goes straight to where files are kept. */
export const pdfRequest = z.strictObject({
  /** The browser picks it, once per file, so a lost reply can't make two. */
  sourceId: z.uuid(),
  botId: z.uuid(),
  /** The file's name becomes the title, without ".pdf". */
  name: z.string().transform((name) => {
    // The database refuses some of what a file's name may hold: control signs and half an emoji. Direction
    // marks could turn round the words next to the name.
    const title = name
      .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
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
export type PdfResponse = { uploadUrl: string };

/** DELETE /api/sources/:sourceId. `fileLeft`: the PDF is forgotten, but its file couldn't be deleted yet. */
export type RemoveResponse = { fileLeft: boolean };
