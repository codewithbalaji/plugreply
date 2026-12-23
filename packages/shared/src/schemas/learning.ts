import { z } from "zod";

/** Messages in the learning queue. One page per message (docs/02). */
export const learnMessage = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("discover"), jobId: z.uuid() }),
  z.strictObject({ type: z.literal("page"), jobId: z.uuid(), sourceId: z.uuid() }),
]);
export type LearnMessage = z.infer<typeof learnMessage>;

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

/** Why a whole run failed. */
export type JobError =
  | "website_closed" // it doesn't open
  | "blocked" // robots.txt closes the whole website
  | "other_site" // it opens as another website; error_detail holds that host
  | "nothing_read"
  | "daily_limit"
  | "timed_out" // no progress for 15 minutes
  | "stopped"
  | "not_started"; // the queue refused the message
