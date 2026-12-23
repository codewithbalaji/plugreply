import { deleteSource } from "@plugreply/db/functions";
import { secretDb } from "../../../../lib/learning";
import { idFrom, ownerRoute } from "../../../../lib/owner-route";

/** Makes the bot forget a page. */
export function DELETE(request: Request, { params }: { params: Promise<{ sourceId: string }> }) {
  return ownerRoute(request, async (supabase) => {
    const sourceId = idFrom((await params).sourceId);
    const account = await supabase.from("accounts").select("id").single();
    if (account.error) throw account.error;
    // The database refuses a page of another account.
    await deleteSource(secretDb(), { accountId: account.data.id, sourceId });
    return {};
  });
}
