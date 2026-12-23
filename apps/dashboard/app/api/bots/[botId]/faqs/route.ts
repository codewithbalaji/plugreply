import { DbError, saveFaq } from "@plugreply/db/functions";
import { AppError } from "@plugreply/shared/errors";
import { type FaqResponse, faqRequest } from "@plugreply/shared/schemas/faqs";
import { learnAnswer, secretDb } from "../../../../../lib/learning";
import { ownBot, ownerRoute } from "../../../../../lib/owner-route";

/** Saves an answer, new or changed, and has the bot learn it. Sending the same text again tries again. */
export function POST(request: Request, { params }: { params: Promise<{ botId: string }> }) {
  return ownerRoute(request, async (supabase): Promise<FaqResponse> => {
    const typed = faqRequest.parse(await request.json().catch(() => null));
    const { botId, accountId } = await ownBot(supabase, (await params).botId);
    const { question, answer } = typed;
    const sourceId = await saveFaq(secretDb(), {
      accountId,
      botId,
      sourceId: typed.sourceId ?? null, // the database refuses an answer of another bot
      question,
      answer,
    }).catch((error) => {
      if (!(error instanceof DbError) || error.code !== "LIMIT_REACHED") throw error;
      throw new AppError("LIMIT_REACHED", "Your plan is full. Remove an answer to add a new one.");
    });
    await learnAnswer(sourceId);
    return { sourceId };
  });
}
