import { changeWebsite, DbError } from "@bellreply/db/functions";
import { AppError } from "@bellreply/shared/errors";
import { limits } from "@bellreply/shared/limits";
import { type LearnResponse, learnRequest, mayUseWords } from "@bellreply/shared/schemas/bots";
import { secretDb, startLearning } from "../../../../../lib/learning";
import { ownBot, ownerRoute } from "../../../../../lib/owner-route";

/** Learn again, or try again after a failure. With a website, the bot moves to that address first. */
export function POST(request: Request, { params }: { params: Promise<{ botId: string }> }) {
  return ownerRoute(request, async (supabase): Promise<LearnResponse> => {
    const { website, mayUse, address } = learnRequest.parse(await request.json().catch(() => null));
    const bot = await ownBot(supabase, (await params).botId);
    const { botId, accountId, status } = bot;
    if (mayUse && !website && address !== bot.address) {
      throw new AppError("NOT_CONFIRMED", mayUseWords.reload);
    }
    if (website) {
      await changeWebsite(secretDb(), { accountId, botId, host: website }).catch((error) => {
        if (!(error instanceof DbError) || error.code !== "LIMIT_REACHED") throw error;
        throw new AppError(
          "LIMIT_REACHED",
          `Your bot already has ${limits.websites} website addresses. Remove one under Your bot, Add to your website. Then change the address.`,
        );
      });
    }
    const type = status === "learning" ? "learn_site" : "relearn_site";
    const jobId = await startLearning({ accountId, botId, type, mayUse }).catch((error) => {
      if (!website || !(error instanceof DbError) || error.code !== "TOO_SOON") throw error;
      throw new AppError(
        "TOO_SOON",
        "Your address is saved. Please start learning later: your bot can learn once an hour, and 10 times a day.",
      );
    });
    return { jobId };
  });
}
