import { AppError } from "@plugreply/shared/errors";
import { limits } from "@plugreply/shared/limits";
import { type CreateBotResponse, createBotRequest } from "@plugreply/shared/schemas/bots";
import { ownerRoute } from "../../../lib/owner-route";

/** Creates a bot for a website. Learning the website joins in phase 2. */
export function POST(request: Request) {
  return ownerRoute(request, async (supabase): Promise<CreateBotResponse> => {
    const { website } = createBotRequest.parse(await request.json().catch(() => null));
    const account = await supabase.from("accounts").select("id").single();
    if (account.error) throw account.error;

    // The address stands in for the business's name until phase 2 reads the real one.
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
      throw new AppError("LIMIT_REACHED", "You already have all the bots in your plan.");
    }
    if (bot.error) throw bot.error;
    return { botId: bot.data.id, publicKey: bot.data.public_key };
  });
}
