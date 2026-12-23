import { AppError } from "@plugreply/shared/errors";
import { limits } from "@plugreply/shared/limits";
import { type CreateBotResponse, createBotRequest } from "@plugreply/shared/schemas/bots";
import { startLearning } from "../../../lib/learning";
import { ownerRoute } from "../../../lib/owner-route";

/** Creates a bot for a website and starts learning it. */
export function POST(request: Request) {
  return ownerRoute(request, async (supabase): Promise<CreateBotResponse> => {
    const { website, mayUse } = createBotRequest.parse(await request.json().catch(() => null));
    const account = await supabase.from("accounts").select("id").single();
    if (account.error) throw account.error;

    // The address stands in for the business's name until the learning worker reads the real one.
    const storeName = website.replace(/^www\./, "").slice(0, limits.storeName);
    const help = " Help";
    const bot = await supabase
      .from("bots")
      .insert({
        account_id: account.data.id,
        name: storeName.slice(0, limits.botName - help.length) + help,
        store_name: storeName,
        website_url: `https://${website}`,
        allowed_domains: [website],
      })
      .select("id, public_key")
      .single();
    if (bot.error?.message === "LIMIT_REACHED") {
      throw new AppError("LIMIT_REACHED", "Your plan doesn't allow more bots.");
    }
    if (bot.error) throw bot.error;

    // The bot is saved. If learning can't start, Home offers to start it, so this isn't an error.
    const { id: botId, public_key: publicKey } = bot.data;
    const jobId = await startLearning({
      accountId: account.data.id,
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
