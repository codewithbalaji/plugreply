import { saveFaq } from "@bellreply/db/functions";
import { faqRequest } from "@bellreply/shared/schemas/faqs";
import { inAnswerWords, learnAnswer, secretDb } from "../../../../../lib/learning";
import { ownBot, ownerRoute } from "../../../../../lib/owner-route";

/** Saves an answer, new or changed, and has the bot learn it. */
export function POST(request: Request, { params }: { params: Promise<{ botId: string }> }) {
  return ownerRoute(request, async (supabase) => {
    // The database refuses the id of anything else: another owner's, another bot's, a page or a PDF.
    const typed = faqRequest.parse(await request.json().catch(() => null));
    const { botId, accountId } = await ownBot(supabase, (await params).botId);
    const toLearn = await saveFaq(secretDb(), { accountId, botId, ...typed }).catch(inAnswerWords);
    if (toLearn) await learnAnswer(toLearn);
    return {};
  });
}
