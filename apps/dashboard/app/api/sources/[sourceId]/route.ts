import { deleteSource } from "@plugreply/db/functions";
import { secretDb } from "../../../../lib/learning";
import { idFrom, ownAccount, ownerRoute } from "../../../../lib/owner-route";

/** Makes the bot forget a page or an answer. */
export function DELETE(request: Request, { params }: { params: Promise<{ sourceId: string }> }) {
  return ownerRoute(request, async (supabase) => {
    const sourceId = idFrom((await params).sourceId);
    // The database refuses one of another account.
    await deleteSource(secretDb(), { accountId: await ownAccount(supabase), sourceId });
    return {};
  });
}
