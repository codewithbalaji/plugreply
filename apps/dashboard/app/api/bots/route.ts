import { AppError } from "@plugreply/shared/errors";
import { type CreateBotResponse, createBotRequest } from "@plugreply/shared/schemas/bots";
import { startLearning } from "../../../lib/learning";
import { startNames } from "../../../lib/names";
import { ownAccount, ownerRoute, waiting } from "../../../lib/owner-route";

/** Creates a bot for a website and starts learning it. */
export function POST(request: Request) {
  return ownerRoute(request, async (supabase): Promise<CreateBotResponse> => {
    const { website, mayUse } = createBotRequest.parse(await request.json().catch(() => null));
    const { id: accountId } = await ownAccount(supabase);

    const { name, storeName } = startNames(website);
    const bot = await supabase
      .from("bots")
      .insert({
        account_id: accountId,
        name,
        store_name: storeName,
        website_url: `https://${website}`,
        allowed_domains: [website],
      })
      .select("id, public_key")
      .single();
    if (bot.error?.message === "WAITING") throw waiting();
    if (bot.error?.message === "LIMIT_REACHED") {
      throw new AppError("LIMIT_REACHED", "Your plan doesn't allow more bots.");
    }
    if (bot.error?.message === "TOO_SOON") {
      throw new AppError(
        "TOO_SOON",
        "You've deleted 5 bots in 24 hours. Please try again tomorrow.",
      );
    }
    if (bot.error) throw bot.error;

    // The bot is saved. If learning can't start, Home offers to start it, so this isn't an error.
    const { id: botId, public_key: publicKey } = bot.data;
    const jobId = await startLearning({
      accountId,
      botId,
      type: "learn_site",
      mayUse,
    }).catch((error: { name?: string; code?: string }) => {
      const { name, code } = error;
      console.error(JSON.stringify({ event: "learning_not_started", botId, name, code }));
      return null;
    });
    return { botId, publicKey, jobId };
  });
}
