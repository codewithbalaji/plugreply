import { botLook, botNames, readLook } from "@plugreply/shared/schemas/bot-settings";
import { botNameFor, startNames } from "../../../../../lib/names";
import { supabase } from "../../../../../lib/supabase";
import type { Contact } from "../rules/Contact";
import type { TryConfig } from "../try/TryChat";

/** What this screen shows. Saving here leaves whatever else is saved as it is. */
export const shownLook = botLook.extend(botNames);
export type ShownLook = ReturnType<typeof shownLook.parse>;

/** What setup shows of it. The bot's name follows the business's there (LookForm). */
export const shortLook = shownLook.pick({ color: true, storeName: true });
type Wanted = Partial<ShownLook> & { name: string };

const columns = "name, store_name, look, rules, website_url";
export type Row = {
  name: string;
  store_name: string;
  look: unknown;
  rules: unknown;
  website_url: string;
};

export function shown({ name, store_name: storeName, look }: Row): ShownLook {
  return { ...readLook(look), name, storeName };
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
      .select(
        "name, store_name, look, rules, website_url, accounts(plans(show_powered_by, max_ai_a_day))",
      )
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
  return { ...words, look: rest, showPoweredBy };
}

/** The same text for the same names and look. The database gives the fields of a look in an order of its own. */
function print({ name, store_name, look }: Row): string {
  const fields = Object.entries(typeof look === "object" ? { ...look } : {});
  return JSON.stringify([name, store_name, fields.sort(([a], [b]) => (a < b ? -1 : 1))]);
}

const isSameLook = (a: Row, b: Row) =>
  print({ ...a, name: b.name, store_name: b.store_name }) === print(b);

/**
 * True when the new names since `seen` are ours, and nobody typed them. Learning (name_business) only takes the place of
 * the names that we made from the website's address, changes both at once, and makes the bot's name from the business's.
 * Another website address always starts with new names (change_website).
 */
export function isNamedByUs(seen: Row, now: Row): boolean {
  const start = startNames(seen.website_url);
  const isStart = seen.name === start.name && seen.store_name === start.storeName;
  return (
    print(seen) !== print(now) &&
    isSameLook(seen, now) &&
    (isStart || now.website_url !== seen.website_url) &&
    now.name === botNameFor(now.store_name)
  );
}

/**
 * The names to save when the row isn't one we know, because of its names only. A new name that the owner left alone is
 * taken over. Undefined when both changed the same name, or when anything else is different: then it is somebody else's
 * work. In setup nobody else is there yet, but learning is: the owner's name wins over ours (isNamedByUs).
 */
function withNewNames(
  { name, storeName }: Wanted,
  known: [Row, ...Row[]],
  now: Row,
  isSetup: boolean,
) {
  const [seen] = known;
  const isMine = name !== seen.name;
  const isMyStoreName = storeName !== undefined && storeName !== seen.store_name;
  // What was sent last comes first: it can be saved although the reply got lost.
  for (const row of isSetup ? [...known].reverse() : [seen]) {
    if (!isSameLook(row, now)) continue;
    const isNew = now.name !== row.name;
    const isNewStoreName = now.store_name !== row.store_name;
    const isClash = (isNew && isMine) || (isNewStoreName && isMyStoreName);
    if (isClash && !(isSetup && isNamedByUs(row, now))) continue;
    return {
      name: isNew && !isMine ? now.name : name,
      storeName: isNewStoreName && !isMyStoreName ? now.store_name : storeName,
    };
  }
}

/**
 * Saves only when the row is still one that this screen knows, but for new names (withNewNames). Otherwise somebody
 * saved in between: nothing is saved, and `row` is theirs. Other changes of the bot, like being seen on a website,
 * don't count. What isn't in `look` stays as it is. `known`: the row as it was last seen, then what was sent since.
 *
 * `contact`: the number or the email that the owner typed in setup. They go in the same change as the look, so never
 * only one of the two is saved. The other rules stay as they are.
 */
export async function saveLook(
  botId: string,
  look: Wanted,
  known: [Row, ...Row[]],
  isSetup: boolean,
  contact: Partial<Contact> = {},
): Promise<{ row: Row; isSaved: boolean }> {
  const signal = AbortSignal.timeout(20_000);
  const { data: now } = await supabase()
    .from("bots")
    .select(`${columns}, updated_at`)
    .eq("id", botId)
    .abortSignal(signal)
    .single();
  if (!now) throw new Error("Couldn't load");
  const { name: _, storeName: __, ...rest } = look;
  const isKnown = known.some((row) => print(row) === print(now));
  const names = isKnown ? look : withNewNames(look, known, now, isSetup);
  if (!names) return { row: now, isSaved: false };
  const before = typeof now.look === "object" ? now.look : null;
  const next = {
    name: names.name,
    store_name: names.storeName ?? now.store_name,
    look: { ...before, ...rest },
    ...(Object.keys(contact).length > 0 && {
      rules: { ...(typeof now.rules === "object" ? now.rules : null), ...contact },
    }),
  };
  known.push({ ...now, ...next }); // the reply can get lost after it was saved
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
