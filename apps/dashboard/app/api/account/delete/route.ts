import type { Db } from "@plugreply/db/client";
import { billingOf, deleteAccount } from "@plugreply/db/functions";
import { AppError } from "@plugreply/shared/errors";
import type { DeleteAccountResponse } from "@plugreply/shared/schemas/deleting";
import { DodoError, dodo, dodoSettings } from "../../../../lib/dodo";
import { queueEmails, secretDb } from "../../../../lib/learning";
import { anyAccount, ownerRoute, readDelete } from "../../../../lib/owner-route";
import { dodoFailed } from "../../billing/door";
import { endEverything } from "../../billing/payments";

/**
 * Deletes the signed-in owner's account: first every plan ends at Dodo, and only then the account is hidden. When Dodo
 * doesn't answer, nothing is deleted. Each step is safe to repeat, so a request that got lost halfway just comes again.
 * The plan here changes when Dodo tells us, as always. Money that comes after all: api/webhooks/dodo.
 */
export function POST(request: Request) {
  return ownerRoute(request, async (supabase): Promise<DeleteAccountResponse> => {
    await readDelete(request);
    const { id: accountId } = await anyAccount(supabase);
    const db = secretDb();
    const hasEnded = await endPlans(db, accountId);
    const deletedAt = await deleteAccount(db, { accountId }).catch((error) => {
      if (!hasEnded) throw error;
      const { name, code } = error as { name?: string; code?: string };
      console.error(JSON.stringify({ event: "plan_ended_not_deleted", accountId, name, code }));
      throw new AppError(
        "INTERNAL",
        "Your plan has ended, but we couldn't delete your account. Please try again.",
      );
    });
    // After bringing a backup back, this line says what to delete again (docs/07).
    console.log(JSON.stringify({ event: "account_deleted", accountId }));
    await queueEmails(db);
    return { deletedAt };
  });
}

/** Asks Dodo, not our database: that can be some seconds behind. False: there was nothing to end. */
async function endPlans(db: Db, accountId: string): Promise<boolean> {
  const { customerId, checkout } = await billingOf(db, { accountId });
  if (!customerId) return false;
  const notEnded = () =>
    new AppError(
      "PAYMENTS_DOWN",
      "We couldn't end your plan, so we deleted nothing. Please try again in a few minutes.",
    );
  const from = dodoSettings();
  if (!from) throw notEnded();
  try {
    const at = dodo(from);
    // First close, then look: so we see what was paid on the page until then.
    if (checkout) await at.closePage(checkout.url);
    return await endEverything(at, customerId);
  } catch (error) {
    if (!(error instanceof DodoError)) throw error;
    dodoFailed(error, accountId);
    throw notEnded();
  }
}
