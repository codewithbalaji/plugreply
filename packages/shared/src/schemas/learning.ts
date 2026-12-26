import { z } from "zod";

/** How many times the run had waited when the message was sent. An older message is dropped. None means 0. */
const round = z.int().min(0).optional();

/** Messages in the learning queue. One page, answer or PDF per message (docs/02). */
export const learnMessage = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("discover"), jobId: z.uuid(), round }),
  z.strictObject({
    type: z.literal("page"),
    jobId: z.uuid(),
    sourceId: z.uuid(),
    round,
    /** Left out when robots.txt lets us in. "ask": the page has to look by itself. */
    robots: z.enum(["closed", "ask"]).optional(),
  }),
  z.strictObject({ type: z.literal("faq"), sourceId: z.uuid() }),
  z.strictObject({ type: z.literal("pdf"), sourceId: z.uuid() }),
  /** An email to an owner: a row in `alerts`. The learning worker sends it. */
  z.strictObject({ type: z.literal("alert"), alertId: z.uuid() }),
  /** An email to the operator: that day the chat found the free AI used up. */
  z.strictObject({ type: z.literal("ai_used_up"), day: z.iso.date() }),
]);
export type LearnMessage = z.infer<typeof learnMessage>;
/** The messages that belong to a run over a website. */
export type RunMessage = Exclude<LearnMessage, { type: "faq" | "pdf" | "alert" | "ai_used_up" }>;

/** Why a page was skipped or couldn't be read. The screens turn these codes into words. */
export type SourceReason =
  | "blocked" // the website's robots.txt asks page readers to stay out
  | "removed" // the owner removed it
  | "gone" // 404 or 410
  | "other_site" // it sends us to a different website
  | "not_a_page" // not a web page
  | "too_big"
  | "no_text" // empty without JavaScript
  | "could_not_open" // timeout, error, or refused
  | "stopped" // the worker was stopped halfway, or the run ended early
  | "daily_limit"; // the day's free AI is used up

/** What is special about a PDF, or why it couldn't be read. */
export type PdfReason =
  | "uploading" // the file isn't here yet
  | "not_uploaded" // we looked, and there was no file
  | "not_a_pdf" // its first letters aren't %PDF-
  | "locked" // it may have a password: the file says it is encrypted
  | "unreadable" // damaged, or the reader failed every time
  | "no_text" // only pictures of pages
  | "cut_short" // learned, but only its first part
  | "stopped" // the worker was stopped, or the queue refused the message
  | "daily_limit"; // the day's free AI is used up

/** Why a whole run failed. */
export type JobError =
  | "website_closed" // it doesn't open
  | "blocked" // robots.txt closes the whole website
  | "other_site" // it opens as another website; error_detail holds that host
  | "google_site" // it is, or opens as, a website that our chat button can't be put on
  | "free_wix" // the same
  | "refused" // it keeps telling us to wait, or says no. The run rests for an hour
  | "nothing_read"
  | "daily_limit"
  | "timed_out" // no progress for 15 minutes
  | "stopped"
  | "not_started"; // the queue refused the message
