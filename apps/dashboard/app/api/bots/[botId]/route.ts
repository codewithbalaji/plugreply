import { deleteBot } from "@bellreply/db/functions";
import { clearFiles } from "../../../../lib/files";
import { secretDb } from "../../../../lib/learning";
import { idFrom, ownAccount, ownerRoute, readDelete } from "../../../../lib/owner-route";

/** Deletes a bot: it is off the website within a minute, and never comes back. Safe to repeat. */
export function DELETE(request: Request, { params }: { params: Promise<{ botId: string }> }) {
  return ownerRoute(request, async (supabase) => {
    await readDelete(request);
    const botId = idFrom((await params).botId);
    const { id: accountId } = await ownAccount(supabase);
    // The database refuses one of another account.
    await deleteBot(secretDb(), { accountId, botId });
    // After bringing a backup back, this line says what to delete again (docs/07).
    console.log(JSON.stringify({ event: "bot_deleted", accountId, botId }));
    await clearFiles(accountId); // what is left goes at night
    return {};
  });
}
