import type { AnswerAi, AnswerModel, LearnAi } from "@plugreply/ai/index";
import type { Db } from "@plugreply/db/client";
import {
  type AnswerSource,
  type BegunMessage,
  type Match,
  matchChunks,
  type Outcome,
  releaseMessage,
  saveAnswer,
  useMessage,
} from "@plugreply/db/functions";
import { checkedAnswer } from "@plugreply/shared/check-answer";
import { greetingReply, isGreeting } from "@plugreply/shared/greeting";
import { limits } from "@plugreply/shared/limits";
import { answerSources, buildPrompt, type PromptInput } from "@plugreply/shared/prompt";
import { readRules } from "@plugreply/shared/schemas/bot-settings";
import type { ChatEvent } from "@plugreply/shared/schemas/chat";
import { searchWords } from "@plugreply/shared/search-words";
import { checkWithUs, contactLinks, fallbackText } from "./fallback";
import type { Pass } from "./session-pass";

/**
 * A try ends within 40 seconds: begin_message lets a resend answer after 60, and two may never write at once.
 * All but the saving has 27, because Cloudflare gives us 30 once the visitor has left. Then there is time for
 * three calls of 4 seconds.
 */
export const answerMs = 27_000;
export const savingMs = 4_000;
const embedMs = 10_000;

/** Bytes of the AI's stream that we wait for: about 17 bits of a word until a sentence is out, then 70. */
const firstBytes = 8_000;
const nextBytes = 32_000;

/** What the log says about an answer (app.ts). Never a word of it. */
export type AnswerLog = {
  outcome: string;
  /** Why it isn't a whole answer from the pages, or what went wrong. */
  reason?: string;
  /** From the request to the first words for the visitor. */
  firstTextMs?: number;
  tokensIn?: number;
  tokensOut?: number;
  /** The answer couldn't be saved. */
  notSaved?: string;
};

type Work = {
  pass: Pass;
  question: string;
  begun: BegunMessage;
  /** When the request came, in ms. */
  started: number;
  ai: LearnAi & AnswerAi;
  model: AnswerModel;
  /** For everything but the saving, and for the saving. */
  db: Db;
  savingDb: Db;
  send: (event: ChatEvent) => void;
  log: AnswerLog;
  /** What the visitor reads when the database is down. */
  busy: string;
};

/** How a question ended. Anything but "answered" gives the message back (save_answer). */
type Ending = {
  outcome: Outcome;
  /** What was shown as an answer. */
  shown?: string;
  /** Something is missing at its end. The visitor gets the buttons too. */
  cutShort?: "not_found" | "ai_unavailable";
  sourceIds?: string[];
  model?: AnswerModel;
};

const codeOf = ({ name, code }: { name: string; code?: string }) =>
  code ? `${name} ${code}` : name;

/** The messages of packages/ai are its own words. Any other could repeat what somebody typed. */
function aiProblem(error: unknown): string {
  const { name, message } = error as Error;
  return message.startsWith("Workers AI") ? message : name;
}

/** Answers one question that begin_message saved, up to `done` or `error` (docs/02, flow 4). Never throws. */
export async function answerMessage(work: Work): Promise<void> {
  const { pass, question, begun, started, ai, model, db, savingDb, log } = work;
  const { accountId, botId, conversationId, isPreview } = pass;
  const { questionId, storeName } = begun;
  const rules = readRules(begun.rules);
  let used = false;

  const send = (event: ChatEvent) => {
    if (event.event === "delta" || event.event === "fallback") {
      log.firstTextMs ??= Date.now() - started;
    }
    work.send(event);
  };
  const sendSources = (items: AnswerSource[]) => {
    if (items.length > 0) send({ event: "sources", data: { items } });
  };
  const sendFallback = (reason: Exclude<Outcome, "answered">, text: string) =>
    send({ event: "fallback", data: { reason, text, contact: contactLinks(rules) } });

  /** The order here is hard rule 5. A test holds it. */
  async function write(): Promise<Ending> {
    if (begun.state !== "new") {
      log.reason = begun.state;
      return { outcome: "limit_reached" };
    }
    if (isGreeting(question)) {
      log.reason = "greeting";
      const shown = greetingReply(storeName);
      send({ event: "delta", data: { text: shown } });
      return { outcome: "answered", shown };
    }

    // The same search and the same prompt as evals/answers.ts, or its score says nothing about this.
    const history = begun.recent.map(({ role, text }) => ({ from: role, text }));
    const before = history.findLast(({ from }) => from === "visitor")?.text;
    const search = before ? `${before}\n${question}` : question;
    let embedding: number[] | undefined;
    try {
      const until = Math.min(Date.now() + embedMs, started + answerMs);
      [embedding] = await ai.embed([search], until);
    } catch (error) {
      log.reason = aiProblem(error);
      return { outcome: "ai_unavailable" };
    }
    const pieces = await matchChunks(db, {
      botId,
      embedding: embedding ?? [],
      query: searchWords(search),
    });
    if (!pieces.some((piece) => piece.similarity >= limits.similar || piece.keywordMatch)) {
      log.reason = "search";
      return { outcome: "not_found" };
    }

    if (!isPreview) {
      used = true; // also when the database counted it and its reply got lost
      const { allowed } = await useMessage(db, { accountId, questionId });
      if (!allowed) {
        log.reason = "month_limit";
        return { outcome: "limit_reached" };
      }
    }
    return askAi(pieces, history);
  }

  async function askAi(pieces: Match[], history: PromptInput["history"]): Promise<Ending> {
    const input: PromptInput = {
      botName: begun.name,
      businessName: storeName,
      tone: rules.tone,
      avoidTopics: rules.avoidTopics,
      contact: { whatsapp: rules.whatsappNumber, email: rules.contactEmail },
      answerLanguage: begun.languages.some((language) => language !== "en") ? "visitor" : "english",
      pieces,
      history,
      question,
    };
    let shown = "";
    let waiting = "";
    const show = () => {
      if (!waiting) return;
      send({ event: "delta", data: { text: waiting } });
      shown += waiting;
      waiting = "";
    };
    try {
      const answer = await ai.generateAnswer({
        model,
        messages: buildPrompt(input),
        until: started + answerMs,
        atLeast: () => (shown ? nextBytes : firstBytes),
      });
      /** When the next batch is asked for, the sentences of the last one are all checked. */
      async function* batches() {
        for await (const batch of answer.text) {
          yield batch;
          show();
        }
      }
      const sentences = checkedAnswer(batches(), answerSources(input));
      let next = await sentences.next();
      while (!next.done) {
        waiting += next.value;
        next = await sentences.next();
      }
      show();
      const { ended, because } = next.value;
      log.reason = because;
      log.tokensIn = answer.usage?.tokensIn;
      log.tokensOut = answer.usage?.tokensOut;
      if (ended === "not_found") return { outcome: "not_found", model };
      return {
        outcome: "answered",
        shown,
        model,
        sourceIds: sourcesOf(shown, pieces, input),
        ...(ended === "cut_short" && {
          cutShort: because === "broke_off" ? "ai_unavailable" : "not_found",
        }),
      };
    } catch (error) {
      log.reason = aiProblem(error); // checkedAnswer throws only when nothing was shown
      return { outcome: "ai_unavailable", model };
    }
  }

  /** Undefined when the chat was deleted meanwhile, or when it can't be saved. */
  async function save({ outcome, sourceIds, model }: Ending, text: string) {
    const answer = {
      ...{ accountId, botId, conversationId, questionId, text, outcome, sourceIds, model },
      tokensIn: log.tokensIn,
      tokensOut: log.tokensOut,
      latencyMs: log.firstTextMs,
    };
    try {
      return await saveAnswer(savingDb, answer).catch(() => saveAnswer(savingDb, answer)); // it saves once
    } catch (error) {
      log.notSaved = codeOf(error as Error);
      if (outcome !== "answered") await giveBack();
    }
  }
  /** Only for a try that can't save. The database does nothing when the message wasn't counted. */
  async function giveBack() {
    if (used) await releaseMessage(savingDb, { accountId, questionId }).catch(() => {});
  }

  try {
    send({ event: "meta", data: { messageId: String(questionId), conversationId } });
    if (begun.state === "saved") {
      const { outcome, text, sources, counted } = begun.answer;
      log.outcome = "saved";
      if (outcome === "answered") {
        send({ event: "delta", data: { text } });
        sendSources(sources);
      } else sendFallback(outcome, text);
      return send({ event: "done", data: { counted } });
    }

    const ending = await write();
    const { outcome, shown = "", cutShort } = ending;
    log.outcome = outcome;
    let text = shown.trim();
    if (outcome !== "answered") {
      text = fallbackText(rules, outcome);
      sendFallback(outcome, text);
    } else if (cutShort) {
      text += `\n\n${checkWithUs}`; // in the history too
      sendFallback(cutShort, checkWithUs);
    }
    const saved = await save(ending, text);
    if (outcome === "answered") sendSources(saved?.sources ?? []);
    const counted = saved?.counted ?? (used && outcome === "answered");
    send({ event: "done", data: { counted } });
  } catch (error) {
    // The database is down, or it is our own mistake. Not saved, so asking again in a minute gets an answer.
    log.outcome = "INTERNAL";
    log.reason = codeOf(error as Error);
    send({ event: "error", data: { error: { code: "INTERNAL", message: work.busy } } });
    await giveBack();
  }
}

/**
 * The pages an answer rests on, up to 3 (save_answer looks up their titles). The AI doesn't tell, so we compare
 * words: the page with most of the answer's words first, and another one only for a quarter of the words that the
 * pages before it don't have. In a Hindi answer from an English page often only the numbers are the same. When
 * nothing is, it is the page that the search found first.
 */
export function sourcesOf(answer: string, pieces: Match[], { businessName, contact }: PromptInput) {
  const wordsIn = (text: string) => new Set(searchWords(text).split(" ").filter(Boolean));
  const words = wordsIn(answer);
  const enough = words.size / 4;
  const pages = pieces.map(({ sourceId, heading, content }) => ({
    sourceId: sourceId as string | undefined,
    words: wordsIn(`${heading ?? ""} ${content}`),
  }));
  // The owner's own number and email are no page.
  const own = `${businessName} WhatsApp ${contact?.whatsapp ?? ""} Email ${contact?.email ?? ""}`;
  pages.push({ sourceId: undefined, words: wordsIn(own) });

  const found = new Set<string>();
  let isFirst = true;
  while (found.size < 3) {
    const shared = pages.map((page) => [...words].filter((word) => page.words.has(word)));
    const best = shared.reduce((a, b) => (b.length > a.length ? b : a));
    if (best.length === 0 || (!isFirst && best.length < enough)) break;
    isFirst = false;
    const { sourceId } = pages[shared.indexOf(best)] ?? {};
    if (sourceId) found.add(sourceId);
    for (const word of best) words.delete(word);
  }
  if (isFirst && pieces[0]) found.add(pieces[0].sourceId);
  return [...found];
}
