import { DailyLimitError, embedModel } from "@plugreply/ai/index";
import { chunkText, chunkVersion, textToEmbed } from "@plugreply/shared/chunks";
import { contactText, nameContact, pageText } from "@plugreply/shared/page-text";
import type { LearnMessage, SourceReason } from "@plugreply/shared/schemas/learning";
import { websiteHost } from "@plugreply/shared/website";
import { pageKey } from "./addresses";
import { type Deps, TryAgain } from "./deps";
import { createVisitor, tryLater } from "./fetch-page";
import { withoutNotes } from "./notes";
import { readTitle } from "./read-html";
import { rulesFrom } from "./robots";

// Two hosts looked up twice (A and AAAA), and three visits with three redirects each. With 4 calls
// to the database, 4 to the AI and 12 more to check a very long page (notes.ts), a page makes at most
// 36 of the 50 requests a run may make.
const visitorRequests = 16;
// shortcut: only the first 100 pieces (about 40,000 tokens) of a page are kept, so one run stays
// inside the free CPU time. Split the page into two messages if real pages turn out longer.
const maxChunks = 100;

const letters = (count: number) =>
  new RegExp(`(?:[\\p{L}\\p{M}\\p{N}][^\\p{L}\\p{M}\\p{N}]*){${count}}`, "u");
const [letters40, letters20] = [letters(40), letters(20)];

/**
 * 40 letters, about one line. Vowel signs count, or Hindi and Tamil would need longer lines than
 * English. Half is enough with a few digits: a phone number, a price or opening hours.
 */
export const hasEnoughWords = (text: string) =>
  letters40.test(text) || (letters20.test(text) && /(?:\p{N}\P{N}*){3}/u.test(text));

/** Reads one page and saves its pieces. Safe to run twice. */
export async function page(
  message: Extract<LearnMessage, { type: "page" }>,
  last: boolean,
  deps: Deps,
): Promise<string> {
  const { store, ai } = deps;
  const { jobId, sourceId } = message;
  const source = await store.getSource({ sourceId });
  // Removed, already counted, or taken over by a later run.
  if (!source?.url || source.jobId !== jobId) return "ignored";

  const close = async (
    status: "skipped" | "failed",
    reason: SourceReason,
    outcome: typeof status | "refused" = status,
  ) => {
    await store.setSourceStatus({ sourceId, status, reason });
    await store.finishJobStep({ jobId, sourceId, outcome });
    return reason;
  };

  const site = websiteHost(source.websiteUrl);
  if (!site) return close("failed", "could_not_open");
  const visitor = createVisitor({
    ...deps.visits,
    site,
    requests: visitorRequests,
    hasPages: true,
  });
  if (message.robots === "closed") return close("skipped", "blocked");
  // discover checked robots.txt moments ago. Older messages have no round, and nobody checked their
  // learned pages.
  const mustAsk =
    message.robots === "ask" || (message.round === undefined && source.status === "learned");
  const address = new URL(source.url);
  const readRules = async (from: URL) =>
    rulesFrom(await visitor.open(new URL("/robots.txt", from).href, "robots"));

  let rules = mustAsk ? await readRules(address) : undefined;
  if (rules && !rules.allows(address)) return close("skipped", "blocked");
  let opened = mustAsk && !rules ? tryLater : await visitor.open(address.href, "page");
  if (opened.ok && opened.url.href !== address.href) {
    // Many websites send visitors of a deleted page to the home page.
    if (pageKey(opened.url) === "" && pageKey(address) !== "") return close("skipped", "gone");
    // The page we were sent to may be closed to us.
    if (!rules || opened.url.origin !== address.origin) rules = await readRules(opened.url);
    if (!rules) opened = tryLater;
    else if (!rules.allows(opened.url)) return close("skipped", "blocked");
  }
  if (!opened.ok) {
    if (opened.retry && !last) throw new TryAgain();
    const isNoLongerAPage = ["gone", "other_site", "not_a_page"].includes(opened.reason);
    if (opened.no) return close("failed", opened.reason, "refused");
    return close(isNoLongerAPage ? "skipped" : "failed", opened.reason);
  }

  try {
    const title = await readTitle(opened.body);
    const file = { name: "page.html", type: "text/html", bytes: opened.body };
    // Often the only place with the phone number and the address. They are the same on every page,
    // so the home page's are enough.
    const isHome = pageKey(address) === "";
    const readContact = async () => {
      try {
        return contactText(await ai.toMarkdown({ ...file, only: "header, footer" }));
      } catch (error) {
        // A new page is better learned without it than not at all. A learned one keeps what it has.
        if (error instanceof DailyLimitError || !last || source.status === "learned") throw error;
        return "";
      }
    };
    const [markdown, contact] = await Promise.all([
      ai.toMarkdown(file),
      isHome ? readContact() : "",
    ]);
    const text = pageText(markdown);
    const contentHash = await sha256(`${embedModel}\n${chunkVersion}\n${text}\n${contact}`);
    // The title is always there, also on a page that is empty without JavaScript.
    const top = pageText(/^---\n[\s\S]*?\n---(\n|$)/.exec(markdown)?.[0] ?? "");
    const isSame = source.status === "learned" && source.contentHash === contentHash;
    // A learned page keeps its old text, whatever this rule thinks of the new one. When only its
    // bottom is left, the website may be down for a moment, so that doesn't replace the old text.
    const isEnough = (own: string, bottom: string) =>
      hasEnoughWords(`${own}\n${source.status === "learned" && !isSame ? "" : bottom}`);
    const body = text.slice(top.length);
    if (!isEnough(body, contact)) return close("failed", "no_text");
    if (isSame) {
      await store.setSourceStatus({ sourceId, status: "learned", reason: null });
    } else {
      // Strangers can write on a page too, and a note to our bot must not reach it.
      const { texts, notes } = await withoutNotes(sourceId, [title ?? "", contact, top, body], ai);
      const [cleanTitle, cleanContact, cleanTop, cleanBody] = texts;
      if (!isEnough(cleanBody, cleanContact)) return close("failed", "no_text");
      // A piece of its own, so that a question about the phone number finds it.
      const own = cleanContact ? chunkText(nameContact(cleanContact)) : [];
      const chunks = [...own, ...chunkText(`${cleanTop}\n${cleanBody}`)].slice(0, maxChunks);
      if (chunks.length === 0) return close("failed", "no_text");
      const embeddings = await ai.embed(chunks.map(textToEmbed));
      await store.replaceSourceChunks({
        sourceId,
        title: title && cleanTitle, // "" when all of it was a note: null would keep the old one
        contentHash,
        embeddingModel: embedModel,
        chunks: chunks.map((chunk, index) => {
          const embedding = embeddings[index];
          if (!embedding) throw new Error("An embedding is missing");
          return { ...chunk, embedding };
        }),
        leftOut: notes,
      });
    }
  } catch (error) {
    if (error instanceof DailyLimitError) {
      await store.failJob({ jobId, error: "daily_limit" });
      return "daily_limit";
    }
    // The owner removed the page while we were reading it. That already counted the step.
    if ((error as { code?: unknown }).code === "REMOVED") return "removed";
    throw error;
  }
  await store.finishJobStep({ jobId, sourceId, outcome: "done" });
  return "learned";
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
