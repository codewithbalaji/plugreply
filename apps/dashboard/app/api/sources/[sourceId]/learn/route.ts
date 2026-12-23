import { retryFaq } from "@plugreply/db/functions";
import { learnAnswer, secretDb } from "../../../../../lib/learning";
import { idFrom, ownAccount, ownerRoute } from "../../../../../lib/owner-route";

/** Tries again to learn an answer, with the text we have. */
export function POST(request: Request, { params }: { params: Promise<{ sourceId: string }> }) {
  return ownerRoute(request, async (supabase) => {
    const sourceId = idFrom((await params).sourceId);
    // The database refuses one of another account, and everything that isn't an answer.
    if (await retryFaq(secretDb(), { accountId: await ownAccount(supabase), sourceId })) {
      await learnAnswer(sourceId);
    }
    return {};
  });
}
