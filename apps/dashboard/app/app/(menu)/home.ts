import { readRules } from "@plugreply/shared/schemas/bot-settings";
import { supabase } from "../../../lib/supabase";
import { withoutContact } from "./chats/one/question";

const dayMs = 24 * 60 * 60_000;
const indiaMs = 5.5 * 60 * 60_000; // ahead of UTC, all year
const patience = () => AbortSignal.timeout(20_000);

/** So many questions the owner should ask before visitors do. */
export const toAsk = 5;

/** What the first steps need, in one question to the database. Row-level security keeps it to the owner's own bot. */
export async function readStart(botId: string) {
  const { data, error } = await supabase()
    .from("bots")
    .select("last_seen_at, rules, sources(id), conversations(visitor_message_count)")
    .eq("id", botId)
    .eq("sources.status", "learned")
    .limit(1, { referencedTable: "sources" })
    .eq("conversations.is_preview", true)
    .gt("conversations.visitor_message_count", 0)
    .limit(toAsk, { referencedTable: "conversations" }) // each has one question or more
    .abortSignal(patience())
    .single();
  if (error) throw error;
  const { whatsappNumber, contactEmail } = readRules(data.rules);
  return {
    /** A visitor's browser has shown the button on the website. */
    isLive: data.last_seen_at !== null,
    hasContact: !!(whatsappNumber || contactEmail),
    /** Any page, PDF or answer. */
    knowsSomething: data.sources.length > 0,
    /** Questions in the owner's own try-outs. */
    asked: data.conversations.reduce((sum, chat) => sum + chat.visitor_message_count, 0),
  };
}
export type Start = Awaited<ReturnType<typeof readStart>>;

/** The first moment of the last 7 days: today in India, and the 6 days before. */
export const weekStart = (now: number) =>
  new Date(Math.floor((now + indiaMs) / dayMs) * dayMs - 6 * dayMs - indiaMs).toISOString();

const sameWords = (question: string) => question.trim().toLowerCase();

/**
 * What the bot brought in the last 7 days. Each number is what the owner can count: in Chats by the time in the list
 * (so the last message), with its choice "Couldn't answer", and in Enquiries. All without the owner's own try-outs.
 */
export async function readWeek(botId: string) {
  const db = supabase();
  const since = weekStart(Date.now());
  const signal = patience();
  const [chats, enquiries, unanswered, answers, aiFailed] = await Promise.all([
    db
      .from("conversations")
      .select("id, leads(id)", { count: "exact", head: true })
      .eq("bot_id", botId)
      .eq("is_preview", false)
      .gte("last_message_at", since)
      // As list_chats: not when somebody only opened it. PostgREST takes "is there a row in leads" beside a column.
      .or("visitor_message_count.gt.0,leads.not.is.null")
      .limit(1) // the count is of all of them. Without this it also puts together up to 1,000 rows that nobody reads
      .abortSignal(signal),
    db
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("bot_id", botId)
      .gte("created_at", since)
      .abortSignal(signal),
    // How many, and the newest ones with their questions. A chat has 30 questions at most.
    db
      .from("conversations")
      .select("id, messages(id, role, content, question_id)", { count: "exact" })
      .eq("bot_id", botId)
      .eq("is_preview", false)
      .gt("unanswered_count", 0)
      .gte("last_message_at", since)
      .or("role.eq.visitor,outcome.eq.not_found", { referencedTable: "messages" })
      .order("last_message_at", { ascending: false })
      .limit(5)
      .abortSignal(signal),
    db
      .from("sources")
      .select("faq_question")
      .eq("bot_id", botId)
      .eq("type", "faq")
      .order("created_at", { ascending: false })
      .limit(100)
      .abortSignal(signal),
    db
      .from("messages")
      .select("id, conversations!inner(is_preview)", { count: "exact", head: true })
      .eq("bot_id", botId)
      .eq("conversations.is_preview", false)
      .eq("outcome", "ai_unavailable")
      .gte("created_at", new Date(Date.now() - dayMs).toISOString())
      .abortSignal(signal),
  ]);
  for (const { error } of [chats, enquiries, unanswered, answers, aiFailed]) {
    if (error) throw error;
  }

  const answered = new Set((answers.data ?? []).map((row) => sameWords(row.faq_question ?? "")));
  const open = (unanswered.data ?? [])
    .flatMap(({ messages }) => {
      const asked = new Map(messages.map(({ id, content }) => [id, content]));
      return messages
        .filter(({ role }) => role === "bot")
        .sort((a, b) => b.id - a.id)
        .map(({ question_id }) => withoutContact(asked.get(question_id ?? 0) ?? ""));
    })
    .find((question) => question && !answered.has(sameWords(question)));
  return {
    chats: chats.count ?? 0,
    enquiries: enquiries.count ?? 0,
    unanswered: unanswered.count ?? 0,
    /** The newest question that it couldn't answer, and that has no answer by now. Without numbers and emails. */
    open,
    /** Questions of the last 24 hours that got no answer because the AI didn't work or was used up. */
    aiFailed: aiFailed.count ?? 0,
  };
}
export type Week = Awaited<ReturnType<typeof readWeek>>;
