import type { JobError, SourceReason } from "@plugreply/shared/schemas/learning";
import { noButton } from "@plugreply/shared/website";

type Words = { title: string; help: string };

const tryAgain: Words = { title: "Learning stopped early", help: "Please try again." };

/** Why a run failed, and what to do next. */
const runs: Record<JobError, Words> = {
  website_closed: {
    title: "We couldn't open your website",
    // It may be down, but also working and refusing us.
    help: "Check the address. If it's right, your website may be down, or it may not let us in. Please try again later.",
  },
  // The card adds from what time the owner can try again.
  refused: {
    title: "Your website didn't let us in",
    help: "Your address works, but the website limits automatic visits.",
  },
  blocked: {
    title: "Your website doesn't let us read it",
    help: "Ask the person who made your website to allow PlugReplyBot. Then try again.",
  },
  other_site: {
    title: "Your address opens another website",
    help: "If the other website is yours, change the address.",
  },
  google_site: { title: "Your address opens a Google Sites website", help: noButton.google_site },
  free_wix: { title: "Your address opens a free Wix website", help: noButton.free_wix },
  nothing_read: {
    title: "We couldn't read any pages",
    help: "We found almost no words on your website. Check that it's the right address. Then try again.",
  },
  daily_limit: {
    title: "We can't read more pages today",
    help: "Too many websites are learning today. Please try again tomorrow.",
  },
  timed_out: tryAgain,
  stopped: tryAgain,
  not_started: { title: "Learning didn't start", help: "Please try again." },
};

/** A newer database can send a code this page doesn't know yet. */
export const runWords = (code: string | null) => runs[code as JobError] ?? tryAgain;

/** Why a page wasn't read. */
const pages: Record<SourceReason, string> = {
  blocked: "Your website asks us not to read this page.",
  removed: "You removed this page.",
  gone: "This page is no longer on your website.",
  other_site: "This page opens another website.",
  not_a_page: "This isn't a web page.",
  too_big: "This page is too big.",
  no_text: "We found almost no words on this page.",
  could_not_open: "This page didn't open.",
  stopped: "We didn't get to this page yet. We'll read it the next time your bot learns.",
  daily_limit: "We can't read more pages today. Learn again tomorrow.",
};

export const pageWords = (code: string | null) => pages[code as SourceReason];
