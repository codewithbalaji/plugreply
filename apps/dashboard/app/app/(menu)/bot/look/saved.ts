import { botLook, botNames, readLook } from "@plugreply/shared/schemas/bot-settings";
import { supabase } from "../../../../../lib/supabase";
import type { TryConfig } from "../try/TryChat";

/** What this screen shows. The logo comes later, and saving here leaves it and whatever else is saved as it is. */
export const shownLook = botLook.omit({ logoUrl: true }).extend(botNames);
export type ShownLook = ReturnType<typeof shownLook.parse>;

const columns = "name, store_name, look";
export type Row = { name: string; store_name: string; look: unknown };

export function shown({ name, store_name: storeName, look }: Row): ShownLook {
  const { logoUrl: _, ...rest } = readLook(look);
  return { ...rest, name, storeName };
}

/** The bot's row, and what the chat window in the dashboard needs besides. */
export async function loadLook(botId: string) {
  const db = supabase();
  const signal = AbortSignal.timeout(20_000);
  const [learned, bot] = await Promise.all([
    db
      .from("sources")
      .select("id", { count: "exact", head: true })
      .eq("bot_id", botId)
      .eq("status", "learned")
      .abortSignal(signal),
    db
      .from("bots")
      .select("name, store_name, look, accounts(plans(show_powered_by, max_ai_a_day))")
      .eq("id", botId)
      .abortSignal(signal)
      .single(),
  ]);
  if (learned.error || bot.error) throw learned.error ?? bot.error;
  const { accounts, ...row } = bot.data;
  const { show_powered_by: showPoweredBy, max_ai_a_day: aDay } = accounts.plans;
  /** `learned`: it knows something, from a page, a PDF or an answer. */
  return { row, showPoweredBy, aDay, learned: !!learned.count };
}

/** What the chat worker gives a website (botConfig in workers/chat-api). */
export function tryConfig(look: ShownLook, showPoweredBy: boolean): TryConfig {
  const { name, storeName, welcome, suggestions, ...rest } = look;
  const words = { name, storeName, welcome, suggestedQuestions: suggestions };
  return { ...words, look: { ...rest, logoUrl: null }, showPoweredBy };
}

/** The same text for the same names and look. The database gives the fields of a look in an order of its own. */
export function print({ name, store_name, look }: Row): string {
  const fields = Object.entries(typeof look === "object" ? { ...look } : {});
  return JSON.stringify([name, store_name, fields.sort(([a], [b]) => (a < b ? -1 : 1))]);
}

/**
 * Saves only when the row is still one that this screen knows, by its print. Otherwise somebody saved in between:
 * nothing is saved, and `row` is theirs. Other changes of the bot, like being seen on a website, don't count.
 */
export async function saveLook(
  botId: string,
  look: ShownLook,
  known: Set<string>,
): Promise<{ row: Row; isSaved: boolean }> {
  const signal = AbortSignal.timeout(20_000);
  const { data: now } = await supabase()
    .from("bots")
    .select(`${columns}, updated_at`)
    .eq("id", botId)
    .abortSignal(signal)
    .single();
  if (!now) throw new Error("Couldn't load");
  if (!known.has(print(now))) return { row: now, isSaved: false };
  const { name, storeName: store_name, ...rest } = look;
  const before = typeof now.look === "object" ? now.look : null;
  const next = { name, store_name, look: { ...before, ...rest } };
  known.add(print(next)); // the reply can get lost after it was saved
  const { data } = await supabase()
    .from("bots")
    .update(next)
    .eq("id", botId)
    .eq("updated_at", now.updated_at)
    .select(columns)
    .abortSignal(signal);
  if (!data?.[0]) throw new Error("Couldn't save");
  return { row: data[0], isSaved: true };
}
