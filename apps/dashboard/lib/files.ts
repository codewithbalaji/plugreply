import { DbError, filesToRemove, forgetFiles } from "@plugreply/db/functions";
import { AppError } from "@plugreply/shared/errors";
import { createFiles } from "@plugreply/shared/files";
import { secretDb } from "./learning";

/**
 * Deletes the files of this account's removed PDFs, also those that arrived after they were deleted. False when
 * one may be left. The database keeps their names, so the next call tries again.
 */
export async function clearFiles(accountId: string): Promise<boolean> {
  try {
    const db = secretDb();
    const files = createFiles(db);
    const keys = await filesToRemove(db, { accountId });
    if (keys.length === 0) return true;
    await files.remove(keys).catch(() => files.remove(keys));
    await forgetFiles(db, { accountId, keys });
    return true;
  } catch (error) {
    const { name, code } = error as { name?: string; code?: string };
    console.error(JSON.stringify({ event: "files_not_removed", name, code }));
    return false;
  }
}

/** What the database says about a PDF, in the owner's words. */
export function inPdfWords(error: unknown): never {
  const code = error instanceof DbError && error.code;
  if (code === "LIMIT_REACHED") {
    throw new AppError(code, "Your plan is full. Remove a PDF to add a new one.");
  }
  if (code === "TOO_SOON") {
    throw new AppError(
      code,
      "You've uploaded or tried again many times in the last 24 hours. Please try again later.",
    );
  }
  throw error;
}
