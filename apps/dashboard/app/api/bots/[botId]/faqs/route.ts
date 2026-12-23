import { DbError, saveFaq } from "@plugreply/db/functions";
import { AppError } from "@plugreply/shared/errors";
import { faqRequest } from "@plugreply/shared/schemas/faqs";
import { learnAnswer, secretDb } from "../../../../../lib/learning";
import { ownBot, ownerRoute } from "../../../../../lib/owner-route";

/** Saves an answer, new or changed, and has the bot learn it. */
export function POST(request: Request, { params }: { params: Promise<{ botId: string }> }) {
  return ownerRoute(request, async (supabase) => {
    // The database refuses the id of anything else: another owner's, another bot's, a page or a PDF.
    const typed = faqRequest.parse(await request.json().catch(() => null));
    const { botId, accountId } = await ownBot(supabase, (await params).botId);
    const toLearn = await saveFaq(secretDb(), { accountId, botId, ...typed }).catch((error) => {
      if (!(error instanceof DbError) || error.code !== "LIMIT_REACHED") throw error;
      throw new AppError("LIMIT_REACHED", "Your plan is full. Remove an answer to add a new one.");
    });
    if (toLearn) await learnAnswer(toLearn);
    return {};
  });
}
