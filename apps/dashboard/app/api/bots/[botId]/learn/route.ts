import { changeWebsite, DbError } from "@plugreply/db/functions";
import { AppError } from "@plugreply/shared/errors";
import { type LearnResponse, learnRequest } from "@plugreply/shared/schemas/bots";
import { secretDb, startLearning } from "../../../../../lib/learning";
import { idFrom, ownerRoute } from "../../../../../lib/owner-route";

/** Learn again, or try again after a failure. With a website, the bot moves to that address first. */
export function POST(request: Request, { params }: { params: Promise<{ botId: string }> }) {
  return ownerRoute(request, async (supabase): Promise<LearnResponse> => {
    const { website } = learnRequest.parse(await request.json().catch(() => null));
    // Row-level security finds only the owner's own bot.
    const bot = await supabase
      .from("bots")
      .select("id, account_id, status")
      .eq("id", idFrom((await params).botId))
      .maybeSingle();
    if (bot.error) throw bot.error;
    if (!bot.data) throw new AppError("NOT_FOUND", "We couldn't find your bot.");

    const { id: botId, account_id: accountId, status } = bot.data;
    if (website) await changeWebsite(secretDb(), { accountId, botId, host: website });
    const type = status === "learning" ? "learn_site" : "relearn_site";
    const jobId = await startLearning({ accountId, botId, type }).catch((error) => {
      if (!website || !(error instanceof DbError) || error.code !== "TOO_SOON") throw error;
      throw new AppError(
        "TOO_SOON",
        "Your new address is saved, but your bot has already tried 10 times today. Please start learning tomorrow.",
      );
    });
    return { jobId };
  });
}
