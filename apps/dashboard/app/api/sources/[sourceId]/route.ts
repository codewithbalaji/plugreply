import { deleteSource } from "@bellreply/db/functions";
import type { RemoveResponse } from "@bellreply/shared/schemas/pdfs";
import { clearFiles } from "../../../../lib/files";
import { secretDb } from "../../../../lib/learning";
import { idFrom, ownAccount, ownerRoute } from "../../../../lib/owner-route";

/** Makes the bot forget a page, an answer or a PDF, whose file goes too. */
export function DELETE(request: Request, { params }: { params: Promise<{ sourceId: string }> }) {
  return ownerRoute(request, async (supabase): Promise<RemoveResponse> => {
    const sourceId = idFrom((await params).sourceId);
    const { id: accountId } = await ownAccount(supabase);
    // The database refuses one of another account.
    await deleteSource(secretDb(), { accountId, sourceId });
    // Also when it had no file: one that couldn't be deleted before may still be there.
    return { fileLeft: !(await clearFiles(accountId)) };
  });
}
