import { deleteSource } from "@plugreply/db/functions";
import { clearFiles } from "../../../../lib/files";
import { secretDb } from "../../../../lib/learning";
import { idFrom, ownAccount, ownerRoute } from "../../../../lib/owner-route";

/** Makes the bot forget a page, an answer or a PDF, whose file goes too. */
export function DELETE(request: Request, { params }: { params: Promise<{ sourceId: string }> }) {
  return ownerRoute(request, async (supabase) => {
    const sourceId = idFrom((await params).sourceId);
    const accountId = await ownAccount(supabase);
    // The database refuses one of another account.
    const file = await deleteSource(secretDb(), { accountId, sourceId });
    if (file) await clearFiles(accountId, file);
    return {};
  });
}
