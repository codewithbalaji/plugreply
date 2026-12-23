import { forgetFiles, oldFiles } from "@plugreply/db/functions";
import { createFiles } from "@plugreply/shared/files";
import { secretDb } from "./learning";

/**
 * Deletes the file of a PDF that was removed, and the older ones of this account that have to go once more. The
 * database keeps their names for that, so a failure here is only logged and the next call tries again.
 */
export async function clearFiles(accountId: string, removed?: string | null): Promise<void> {
  try {
    const db = secretDb();
    const files = createFiles(db);
    if (removed) await files.remove([removed]);
    const keys = await oldFiles(db, { accountId });
    if (keys.length === 0) return;
    await files.remove(keys);
    await forgetFiles(db, { accountId, keys });
  } catch (error) {
    const { name, code } = error as { name?: string; code?: string };
    console.error(JSON.stringify({ event: "files_not_removed", name, code }));
  }
}
