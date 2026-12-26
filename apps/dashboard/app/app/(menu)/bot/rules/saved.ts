import { type BotRules, botRules, readRules } from "@bellreply/shared/schemas/bot-settings";
import { supabase } from "../../../../../lib/supabase";

/** What this screen shows. The other rules work in a later phase, and saving here leaves them as they are. */
export const shownRules = botRules.pick({
  tone: true,
  avoidTopics: true,
  unknownReply: true,
  whatsappNumber: true,
  contactEmail: true,
  leadMode: true,
});
export type ShownRules = ReturnType<typeof shownRules.parse>;

async function read(botId: string) {
  const { data, error } = await supabase()
    .from("bots")
    .select("rules, updated_at")
    .eq("id", botId)
    .abortSignal(AbortSignal.timeout(20_000))
    .single();
  if (error) throw new Error("Couldn't load");
  return data;
}
export const loadRules = async (botId: string): Promise<BotRules> =>
  readRules((await read(botId)).rules);

/**
 * Saves only these, on top of what is saved by now: another tab may have changed the rest. When something
 * changes the bot between reading and saving, nothing is saved, and the owner can try again.
 */
export async function saveRules(botId: string, changes: Partial<ShownRules>): Promise<BotRules> {
  const now = await read(botId);
  const rules = { ...(typeof now.rules === "object" ? now.rules : null), ...changes };
  const { data } = await supabase()
    .from("bots")
    .update({ rules })
    .eq("id", botId)
    .eq("updated_at", now.updated_at)
    .select("rules")
    .abortSignal(AbortSignal.timeout(20_000));
  if (!data?.[0]) throw new Error("Couldn't save");
  return readRules(data[0].rules);
}
