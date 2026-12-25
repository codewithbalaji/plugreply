import { DbError, keepAccount } from "@plugreply/db/functions";
import { AppError } from "@plugreply/shared/errors";
import type { KeepAccountResponse } from "@plugreply/shared/schemas/deleting";
import { secretDb } from "../../../../lib/learning";
import { anyAccount, ownerRoute } from "../../../../lib/owner-route";

/**
 * Brings a deleted account back within its 7 days. Works also while deleting is switched off (canDelete): nobody may be
 * stuck with an account that was deleted before that.
 */
export function POST(request: Request) {
  return ownerRoute(request, async (supabase): Promise<KeepAccountResponse> => {
    const { id: accountId } = await anyAccount(supabase);
    const kept = await keepAccount(secretDb(), { accountId }).catch((error) => {
      if (!(error instanceof DbError) || error.code !== "TOO_LATE") throw error;
      throw new AppError(
        "TOO_LATE",
        "The 7 days are over, so you can't keep this account any more.",
      );
    });
    console.log(JSON.stringify({ event: "account_kept", accountId }));
    return kept;
  });
}
