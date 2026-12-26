import type { Db } from "./client";
import type { Database } from "./database.types";

/** `code` is what the function raised (NOT_FOUND, LIMIT_REACHED, ...), or the Postgres code. */
export class DbError extends Error {
  constructor(
    readonly code: string,
    name: string,
  ) {
    // Postgres's own message can repeat what the owner typed, so it stops here.
    super(`${name}: ${code}`);
    this.name = "DbError";
  }
}

type Functions = Database["public"]["Functions"];
/** The generated types don't say that an argument may be null. */
type Args<Name extends keyof Functions> = {
  [Key in keyof Functions[Name]["Args"]]: Functions[Name]["Args"][Key] | null;
};

async function call<Name extends keyof Functions>(
  db: Db,
  name: Name,
  args: Args<Name>,
  signal?: AbortSignal,
): Promise<Functions[Name]["Returns"]> {
  const request = db.rpc(name, args as never);
  const { data, error } = await (signal ? request.abortSignal(signal) : request);
  if (error) {
    const raised = error.code === "P0001"; // `raise exception 'CODE'`
    // No code at all means the database didn't answer.
    throw new DbError((raised ? error.message : error.code) || "NO_ANSWER", name);
  }
  return data as Functions[Name]["Returns"];
}

/** The owner said that we may use the bot's website. createJob refuses without it (NOT_CONFIRMED). */
export async function confirmWebsite(
  db: Db,
  { accountId, botId }: { accountId: string; botId: string },
): Promise<void> {
  await call(db, "confirm_website", { p_account_id: accountId, p_bot_id: botId });
}

export function createJob(
  db: Db,
  job: { accountId: string; botId: string; type: "learn_site" | "relearn_site" },
): Promise<string> {
  return call(db, "create_job", {
    p_account_id: job.accountId,
    p_bot_id: job.botId,
    p_type: job.type,
  });
}

/** Only while no page is learned (HAS_PAGES), and with room in the list of addresses (LIMIT_REACHED). `host` has no https://. */
export async function changeWebsite(
  db: Db,
  { accountId, botId, host }: { accountId: string; botId: string; host: string },
): Promise<void> {
  await call(db, "change_website", { p_account_id: accountId, p_bot_id: botId, p_host: host });
}

export type Job = {
  jobId: string;
  accountId: string;
  botId: string;
  type: string;
  status: string;
  websiteUrl: string;
  updatedAt: string;
};

export async function getJob(db: Db, { jobId }: { jobId: string }): Promise<Job | undefined> {
  const [row] = await call(db, "get_job", { p_job_id: jobId });
  return (
    row && {
      jobId: row.job_id,
      accountId: row.account_id,
      botId: row.bot_id,
      type: row.type,
      status: row.status,
      websiteUrl: row.website_url,
      updatedAt: row.updated_at,
    }
  );
}

/** Pages go in best first. The result is the pages this run has to read. */
export async function addSources(
  db: Db,
  { jobId, pages }: { jobId: string; pages: { url: string; priority: number; blocked: boolean }[] },
): Promise<{ sourceId: string; url: string }[]> {
  const rows = await call(db, "add_sources", { p_job_id: jobId, p_pages: pages });
  return rows.map((row) => ({ sourceId: row.source_id, url: row.url }));
}

export type Source = {
  sourceId: string;
  accountId: string;
  botId: string;
  jobId: string | null;
  type: string;
  url: string | null;
  title: string | null;
  status: string;
  contentHash: string | null;
  websiteUrl: string;
};

export async function getSource(
  db: Db,
  { sourceId }: { sourceId: string },
): Promise<Source | undefined> {
  const [row] = await call(db, "get_source", { p_source_id: sourceId });
  return (
    row && {
      sourceId: row.source_id,
      accountId: row.account_id,
      botId: row.bot_id,
      jobId: row.job_id,
      type: row.type,
      url: row.url,
      title: row.title,
      status: row.status,
      contentHash: row.content_hash,
      websiteUrl: row.website_url,
    }
  );
}

type Piece = { heading: string | null; content: string; tokenCount: number; embedding: number[] };
/** The pieces the way the database reads them. */
const pieces = (chunks: Piece[]) =>
  chunks.map(({ heading, content, tokenCount, embedding }) => ({
    heading,
    content,
    token_count: tokenCount,
    embedding,
  }));

/** The notes to a chatbot that aren't in the pieces. Without one, the call also fits a database from before them. */
const notes = (leftOut: string[]) => (leftOut.length > 0 ? { p_left_out: leftOut } : {});

export async function replaceSourceChunks(
  db: Db,
  source: {
    sourceId: string;
    title: string | null;
    contentHash: string;
    embeddingModel: string;
    chunks: Piece[];
    leftOut: string[];
  },
): Promise<void> {
  await call(db, "replace_source_chunks", {
    p_source_id: source.sourceId,
    p_title: source.title,
    p_content_hash: source.contentHash,
    p_embedding_model: source.embeddingModel,
    p_chunks: pieces(source.chunks),
    ...notes(source.leftOut),
  });
}

export async function setSourceStatus(
  db: Db,
  source: { sourceId: string; status: "learned" | "skipped" | "failed"; reason: string | null },
): Promise<void> {
  await call(db, "set_source_status", {
    p_source_id: source.sourceId,
    p_status: source.status,
    p_reason: source.reason,
  });
}

/** The run's round and the seconds it still has to wait (null: it isn't waiting). Undefined when it has ended. */
export async function getRound(
  db: Db,
  { jobId }: { jobId: string },
): Promise<{ round: number; secondsLeft: number | null } | undefined> {
  const [row] = await call(db, "get_round", { p_job_id: jobId });
  return row && { round: row.round, secondsLeft: row.seconds_left };
}

/**
 * The website asked us to wait. Gives the seconds the whole run waits, or null when this round's wait
 * has already started or the run ends here.
 */
export function pauseJob(
  db: Db,
  /** `sourceId` is the page that was refused, when it was one. */
  pause: { jobId: string; round: number; seconds: number; sourceId?: string },
): Promise<number | null> {
  return call(db, "pause_job", {
    p_job_id: pause.jobId,
    p_round: pause.round,
    p_seconds: pause.seconds,
    p_source_id: pause.sourceId, // left out when undefined
  });
}

/** Ends the wait. True only for the first message that asks. */
export function resumeJob(
  db: Db,
  { jobId, round }: { jobId: string; round: number },
): Promise<boolean> {
  return call(db, "resume_job", { p_job_id: jobId, p_round: round });
}

/** True when this page closed the run. "refused": the website said no to this page (403). */
export function finishJobStep(
  db: Db,
  step: { jobId: string; sourceId: string; outcome: "done" | "skipped" | "failed" | "refused" },
): Promise<boolean> {
  return call(db, "finish_job_step", {
    p_job_id: step.jobId,
    p_source_id: step.sourceId,
    p_outcome: step.outcome,
  });
}

export async function failJob(
  db: Db,
  job: { jobId: string; error: string; detail?: string },
): Promise<void> {
  await call(db, "fail_job", {
    p_job_id: job.jobId,
    p_error: job.error,
    p_detail: job.detail ?? null,
  });
}

export async function nameBusiness(
  db: Db,
  { botId, name }: { botId: string; name: string },
): Promise<void> {
  await call(db, "name_business", { p_bot_id: botId, p_name: name });
}

/** Changes this answer, or adds it when there is none with this id. Null when the same text is learned already. */
export function saveFaq(
  db: Db,
  faq: {
    accountId: string;
    botId: string;
    sourceId: string;
    question: string;
    answer: string;
  },
): Promise<string | null> {
  return call(db, "save_faq", {
    p_account_id: faq.accountId,
    p_bot_id: faq.botId,
    p_source_id: faq.sourceId,
    p_question: faq.question,
    p_answer: faq.answer,
  });
}

/** Makes an answer wait again. False when it is learned already. */
export function retryFaq(
  db: Db,
  { accountId, sourceId }: { accountId: string; sourceId: string },
): Promise<boolean> {
  return call(db, "retry_faq", { p_account_id: accountId, p_source_id: sourceId });
}

/** False when it is learned: a newer message was faster. */
export function failFaq(
  db: Db,
  { sourceId, reason }: { sourceId: string; reason: string },
): Promise<boolean> {
  return call(db, "fail_faq", { p_source_id: sourceId, p_reason: reason });
}

/** `isLearned`: this text needs no more work. */
export async function getFaq(
  db: Db,
  { sourceId }: { sourceId: string },
): Promise<{ question: string; answer: string; isLearned: boolean } | undefined> {
  const [row] = await call(db, "get_faq", { p_source_id: sourceId });
  return row && { question: row.question, answer: row.answer, isLearned: row.is_learned };
}

/** False when the owner changed or removed the answer meanwhile. */
export function learnFaq(
  db: Db,
  faq: {
    sourceId: string;
    question: string;
    answer: string;
    embeddingModel: string;
    tokenCount: number;
    embedding: number[];
  },
): Promise<boolean> {
  return call(db, "learn_faq", {
    p_source_id: faq.sourceId,
    p_question: faq.question,
    p_answer: faq.answer,
    p_embedding_model: faq.embeddingModel,
    p_token_count: faq.tokenCount,
    p_embedding: faq.embedding,
  });
}

/** The browser picks `sourceId`. Gives the key for the file: the first one, when that PDF was started before. */
export function addPdf(
  db: Db,
  pdf: {
    accountId: string;
    botId: string;
    sourceId: string;
    title: string;
    fileKey: string;
    fileSize: number;
  },
): Promise<string> {
  return call(db, "add_pdf", {
    p_account_id: pdf.accountId,
    p_bot_id: pdf.botId,
    p_source_id: pdf.sourceId,
    p_title: pdf.title,
    p_file_key: pdf.fileKey,
    p_file_size: pdf.fileSize,
  });
}

/** The file came, or the owner tries again. False when it is finished already, or still waits. */
export function retryPdf(
  db: Db,
  { accountId, sourceId }: { accountId: string; sourceId: string },
): Promise<boolean> {
  return call(db, "retry_pdf", { p_account_id: accountId, p_source_id: sourceId });
}

/** `fileKey` is null when it is finished: nothing needs its file any more. */
export async function getPdf(
  db: Db,
  { sourceId }: { sourceId: string },
): Promise<{ fileKey: string | null; title: string; isLearned: boolean } | undefined> {
  const [row] = await call(db, "get_pdf", { p_source_id: sourceId });
  return (
    row && {
      fileKey: row.file_key,
      title: row.title,
      isLearned: row.is_learned,
    }
  );
}

/** False when it is finished already, or gone. */
export function failPdf(
  db: Db,
  { sourceId, reason }: { sourceId: string; reason: string },
): Promise<boolean> {
  return call(db, "fail_pdf", { p_source_id: sourceId, p_reason: reason });
}

/** False when the owner removed it meanwhile. */
export function learnPdf(
  db: Db,
  pdf: {
    sourceId: string;
    reason: string | null;
    embeddingModel: string;
    chunks: Piece[];
    leftOut: string[];
  },
): Promise<boolean> {
  return call(db, "learn_pdf", {
    p_source_id: pdf.sourceId,
    p_reason: pdf.reason,
    p_embedding_model: pdf.embeddingModel,
    p_chunks: pieces(pdf.chunks),
    ...notes(pdf.leftOut),
  });
}

/** Files that nothing needs any more, of removed and learned PDFs. One can arrive after it was deleted, so they stay on this list for 3 hours. */
export function filesToRemove(db: Db, { accountId }: { accountId: string }): Promise<string[]> {
  return call(db, "files_to_remove", { p_account_id: accountId });
}

/** Call it when these files are really gone. */
export async function forgetFiles(
  db: Db,
  { accountId, keys }: { accountId: string; keys: string[] },
): Promise<void> {
  await call(db, "forget_files", { p_account_id: accountId, p_file_keys: keys });
}

/** Gives the key of the file to delete, or null when there is none. */
export function deleteSource(
  db: Db,
  { accountId, sourceId }: { accountId: string; sourceId: string },
): Promise<string | null> {
  return call(db, "delete_source", { p_account_id: accountId, p_source_id: sourceId });
}

export function accountPageCount(db: Db, { accountId }: { accountId: string }): Promise<number> {
  return call(db, "account_page_count", { p_account_id: accountId });
}

export type Match = {
  chunkId: number;
  sourceId: string;
  url: string | null;
  heading: string | null;
  content: string;
  similarity: number;
  keywordMatch: boolean;
  score: number;
};

export async function matchChunks(
  db: Db,
  search: {
    botId: string;
    embedding: number[];
    query: string;
    matchCount?: number;
    candidates?: number;
  },
): Promise<Match[]> {
  const rows = await call(db, "match_chunks", {
    p_bot_id: search.botId,
    p_embedding: JSON.stringify(search.embedding),
    p_query: search.query,
    // Left out when undefined, so the database's own defaults count.
    p_match_count: search.matchCount,
    p_candidates: search.candidates,
  });
  return rows.map((row) => ({
    chunkId: row.chunk_id,
    sourceId: row.source_id,
    url: row.url,
    heading: row.heading,
    content: row.content,
    similarity: row.similarity,
    keywordMatch: row.keyword_match,
    score: row.score,
  }));
}

export type Bot = {
  botId: string;
  accountId: string;
  name: string;
  storeName: string;
  allowedDomains: string[];
  /** As the owner saved it. Read it with readLook (shared/schemas/bot-settings). */
  look: unknown;
  /** The same, with readRules. */
  rules: unknown;
  /** What the plan allows: en, hi, ta. */
  languages: string[];
  status: "learning" | "ready";
  showPoweredBy: boolean;
};

/** The bot behind the key in a website's code. Undefined when it is paused, or its account has ended. */
export async function resolveBot(
  db: Db,
  { publicKey }: { publicKey: string },
): Promise<Bot | undefined> {
  const [row] = await call(db, "resolve_bot", { p_public_key: publicKey });
  return (
    row && {
      botId: row.bot_id,
      accountId: row.account_id,
      name: row.name,
      storeName: row.store_name,
      allowedDomains: row.allowed_domains,
      look: row.look,
      rules: row.rules,
      languages: row.languages,
      status: row.status as Bot["status"],
      showPoweredBy: row.show_powered_by,
    }
  );
}

/**
 * The button was seen on one of the owner's websites. Writes at most every 10 minutes. The result is like that
 * of alertsToQueue: put an `alert` message in the learning queue for each.
 */
export async function markBotSeen(db: Db, { botId }: { botId: string }): Promise<string[]> {
  return (await call(db, "mark_bot_seen", { p_bot_id: botId })) ?? [];
}

/** At most 10 emails, each given out once in 10 minutes. Put an `alert` message in the learning queue for each. */
export function alertsToQueue(db: Db): Promise<string[]> {
  return call(db, "alerts_to_queue", {});
}

/** Dates are strings: a day like 2027-01-14, only `endsAt` has a time too. */
export type Alert = {
  /** This try included. */
  attempts: number;
  /** The address the owner signs in with. Never log it. */
  email: string | null;
} & (
  | {
      kind: "learn_done" | "bot_live";
      storeName: string;
      websiteUrl: string;
      /** Learned pages. */
      pages: number;
    }
  | {
      kind: "usage_80" | "usage_100";
      /** As it is now, so it can be more than when the email was written. */
      used: number;
      limit: number;
      planName: string;
      /** The day the count starts again. */
      resetsOn: string;
    }
  | { kind: "payment_failed"; planName: string; endsAt: string }
  /** `planName` is the smaller plan. `chatsGoOn`: from this day old chats go. */
  | { kind: "plan_smaller"; planName: string; chatsGoOn: string }
  /** Nothing about the visitor. `isLast`: the last one of a day, so later enquiries come without an email. */
  | { kind: "new_enquiry"; isLast: boolean }
  /** `endsAt`: until this day the owner can keep the account. */
  | { kind: "account_deleted"; endsAt: string }
  /** The owner may start. `hasWebsite`: they gave us one on the welcome page, so setup has it already. */
  | { kind: "let_in"; hasWebsite: boolean }
);

/**
 * Takes an email for 5 minutes. `waitSeconds`: another worker has it, or it rests after a failure, for so long.
 * Undefined: it is sent, or may not go now.
 */
export async function claimAlert(
  db: Db,
  { alertId }: { alertId: string },
): Promise<Alert | { waitSeconds: number } | undefined> {
  const [row] = await call(db, "claim_alert", { p_alert_id: alertId });
  if (!row) return undefined;
  // The generated types don't say that it may be null.
  if ((row.wait_seconds as number | null) !== null) return { waitSeconds: row.wait_seconds };
  const { attempts, email, plan_name: planName } = row;
  const kind = row.kind as Alert["kind"];
  switch (kind) {
    case "usage_80":
    case "usage_100":
      return {
        kind,
        attempts,
        email,
        used: row.used,
        limit: row.msg_limit,
        planName,
        resetsOn: row.resets_on,
      };
    case "payment_failed":
      return { kind, attempts, email, planName, endsAt: row.ends_at };
    case "plan_smaller":
      return { kind, attempts, email, planName, chatsGoOn: row.chats_go_on };
    case "new_enquiry":
      return { kind, attempts, email, isLast: row.is_last };
    case "account_deleted":
      return { kind, attempts, email, endsAt: row.ends_at };
    case "let_in":
      return { kind, attempts, email, hasWebsite: !!row.website_url };
    default:
      return {
        kind,
        attempts,
        email,
        storeName: row.store_name,
        websiteUrl: row.website_url,
        pages: row.pages,
      };
  }
}

/**
 * Accounts whose plan is over go to Free. Sign-ins whose link nobody opened for 7 days go too. `ended`: how many plans.
 * `overdue`: plans whose payment date is 7 days past without news from Dodo, only counted. Twice at once does no harm.
 */
export async function endExpiredPlans(db: Db): Promise<{ ended: number; overdue: number }> {
  const [row] = await call(db, "end_expired_plans", {});
  if (!row) throw new DbError("NO_ANSWER", "end_expired_plans");
  return { ended: row.ended, overdue: row.overdue };
}

/** What happened in the last 24 hours. */
export type MorningNumbers = {
  chats: number;
  answers: number;
  notFound: number;
  /** Everything the AI wrote, try-outs too. */
  aiAnswers: number;
  enquiries: number;
  failedPages: number;
  failedEmails: number;
  databaseMb: number;
  /** Counted when their email is confirmed. */
  newAccounts: number;
  /** All who did the welcome page and aren't let in yet, not only of these 24 hours. */
  waiting: number;
};

/** For the morning email to the operator. Only numbers. */
export async function morningNumbers(db: Db): Promise<MorningNumbers> {
  const [row] = await call(db, "morning_numbers", {});
  if (!row) throw new DbError("NO_ANSWER", "morning_numbers");
  return {
    chats: row.chats,
    answers: row.answers,
    notFound: row.not_found,
    aiAnswers: row.ai_answers,
    enquiries: row.enquiries,
    failedPages: row.failed_pages,
    failedEmails: row.failed_emails,
    databaseMb: row.database_mb,
    newAccounts: row.new_accounts,
    waiting: row.waiting,
  };
}

/** All eight states at Dodo, as in shared/schemas/billing. */
export type SubscriptionStatus =
  "pending" | "active" | "past_due" | "on_hold" | "paused" | "cancelled" | "failed" | "expired";

export type Billing = {
  /** Dodo's number for the account. */
  customerId: string | null;
  /**
   * The one that gives the plan, or one whose payment is still open, also after the plan ended because of it. Else one
   * that was never paid (`isPaid` false) and isn't over: it gives no plan, but its money can still come. So end it at
   * Dodo before the owner buys another one. Null when there is none: then the owner can buy. `planId` is what Dodo has.
   */
  subscription: {
    id: string;
    planId: string;
    status: SubscriptionStatus;
    cancelAtEnd: boolean;
    nextPlanId: string | null;
    isPaid: boolean;
  } | null;
  /** The last payment page, for the 20 minutes it can be paid at Dodo. Null when a subscription came from it. */
  checkout: { planId: string; url: string; openedAt: string } | null;
};

export async function billingOf(db: Db, { accountId }: { accountId: string }): Promise<Billing> {
  const [row] = await call(db, "billing_of", { p_account_id: accountId });
  if (!row) return { customerId: null, subscription: null, checkout: null };
  // The generated types don't say that these may be null.
  const subscriptionId = row.subscription_id as string | null;
  const url = row.checkout_url as string | null;
  return {
    customerId: row.customer_id,
    subscription: subscriptionId
      ? {
          id: subscriptionId,
          planId: row.plan_id,
          status: row.status as SubscriptionStatus,
          cancelAtEnd: row.cancel_at_end,
          nextPlanId: row.next_plan_id,
          isPaid: row.is_paid,
        }
      : null,
    checkout: url ? { planId: row.checkout_plan_id, url, openedAt: row.checkout_at } : null,
  };
}

/** Saves the customer that Dodo made. The first one of an account stays: use the one that comes back. */
export function saveCustomer(
  db: Db,
  { accountId, customerId }: { accountId: string; customerId: string },
): Promise<string> {
  return call(db, "save_customer", { p_account_id: accountId, p_customer_id: customerId });
}

/**
 * Keeps the payment page for billingOf, and gives the one to use: a page for the same plan that is under 15 minutes old
 * wins, so two requests at the same moment get one. `replaces` is the page that was found used up or closed: that one
 * never wins. Raises NOT_FOUND when the customer isn't saved yet.
 */
export function saveCheckout(
  db: Db,
  page: { accountId: string; planId: string; url: string; replaces?: string | null },
): Promise<string> {
  return call(db, "save_checkout", {
    p_account_id: page.accountId,
    p_plan_id: page.planId,
    p_url: page.url,
    p_replaces: page.replaces ?? null,
  });
}

/** The subscription as Dodo has it now. Dates as Dodo writes them. */
export type DodoState = {
  id: string;
  customerId: string;
  /** Null: a product that isn't ours. */
  planId: string | null;
  status: SubscriptionStatus;
  /** At least one of its payments succeeded, ever. Without that it gives no plan, whatever its status. */
  isPaid: boolean;
  cancelAtEnd: boolean;
  /** The next payment date. */
  paidUntil: string;
  createdAt: string;
  nextPlanId: string | null;
  nextPlanAt: string | null;
};

/**
 * One message from Dodo, all in one step. `lookedAt` is the moment before we asked Dodo for `subscription`: an older
 * look changes nothing. No subscription: the message is about something else, or (`problem`) Dodo doesn't know the one it
 * names. A message that ended as unknown_customer, unknown_product or not_at_dodo is handled again when Dodo sends it
 * again. `twoSubscriptions`: the account pays twice. `accountDeleted`: its owner deleted it, also when the message was
 * handled before: nobody may go on paying for it.
 */
export async function applyBillingEvent(
  db: Db,
  event: {
    eventId: string;
    type: string;
    lookedAt: string;
    pastDueEndsAt: string | null;
    subscription: DodoState | null;
    problem?: "not_at_dodo";
  },
): Promise<{
  result:
    | "applied"
    | "repeated"
    | "older"
    | "unknown_customer"
    | "unknown_product"
    | "not_at_dodo"
    | "ignored";
  twoSubscriptions: boolean;
  accountDeleted: boolean;
}> {
  const { subscription } = event;
  const [row] = await call(db, "apply_billing_event", {
    p_event_id: event.eventId,
    p_type: event.type,
    p_looked_at: event.lookedAt,
    p_past_due_ends_at: event.pastDueEndsAt,
    p_problem: event.problem ?? null,
    p_subscription: subscription && {
      id: subscription.id,
      customer_id: subscription.customerId,
      plan_id: subscription.planId,
      status: subscription.status,
      is_paid: subscription.isPaid,
      cancel_at_end: subscription.cancelAtEnd,
      paid_until: subscription.paidUntil,
      created_at: subscription.createdAt,
      next_plan_id: subscription.nextPlanId,
      next_plan_at: subscription.nextPlanAt,
    },
  });
  if (!row) throw new DbError("NO_ANSWER", "apply_billing_event");
  type Result = Awaited<ReturnType<typeof applyBillingEvent>>["result"];
  return {
    result: row.result as Result,
    twoSubscriptions: row.two_subscriptions,
    accountDeleted: row.account_deleted,
  };
}

/** Hides a bot and deletes what it learned. Safe to repeat. Then clear its files (clearFiles in the dashboard). */
export async function deleteBot(
  db: Db,
  { accountId, botId }: { accountId: string; botId: string },
): Promise<void> {
  await call(db, "delete_bot", { p_account_id: accountId, p_bot_id: botId });
}

/**
 * Hides the account and writes the email about it. First end its plans at Dodo. Gives the moment, which stays the same
 * when it is repeated.
 */
export function deleteAccount(db: Db, { accountId }: { accountId: string }): Promise<string> {
  return call(db, "delete_account", { p_account_id: accountId });
}

/** For 7 days (TOO_LATE after them). `wasPaid`: there was a paid plan, so the account is on Free now. Safe to repeat. */
export async function keepAccount(
  db: Db,
  { accountId }: { accountId: string },
): Promise<{ wasPaid: boolean }> {
  return { wasPaid: await call(db, "keep_account", { p_account_id: accountId }) };
}

/** The sentence that the owner ticked, word for word. It comes from yesWords, never from the browser. */
type Words = string;

/**
 * The answers of the welcome page. With `yeses`: the page itself, where the Terms must be ticked. Without: the owner
 * changes the answers later (NOT_FOUND when that page isn't done yet). A box that wasn't ticked is null, and saves
 * nothing. Safe to repeat.
 */
export async function saveWelcome(
  db: Db,
  welcome: {
    accountId: string;
    /** A host, without https://. Null: no website yet. */
    website: string | null;
    kind: string | null;
    heardFrom: string | null;
    yeses?: {
      terms: { words: Words; version: string };
      email: Words | null;
      whatsapp: { words: Words; number: string } | null;
    };
  },
): Promise<void> {
  const { yeses } = welcome;
  await call(db, "save_welcome", {
    p_account_id: welcome.accountId,
    p_website: welcome.website,
    p_kind: welcome.kind,
    p_heard_from: welcome.heardFrom,
    p_terms_words: yeses?.terms.words ?? null,
    p_terms_version: yeses?.terms.version ?? null,
    p_email_words: yeses?.email ?? null,
    p_whatsapp_words: yeses?.whatsapp?.words ?? null,
    p_whatsapp: yeses?.whatsapp?.number ?? null,
  });
}

/**
 * A yes to news, or taking it back. Gives the moment of the yes, or null after a no. The same answer again changes
 * nothing. A no to WhatsApp deletes the number. TOO_SOON after too many in one day, but a no always counts.
 */
export function setYes(
  db: Db,
  yes: {
    accountId: string;
    what: "email" | "whatsapp";
    on: boolean;
    words: Words;
    /** Only with a yes to WhatsApp. */
    number?: string;
  },
): Promise<string | null> {
  return call(db, "set_yes", {
    p_account_id: yes.accountId,
    p_what: yes.what,
    p_is_yes: yes.on,
    p_words: yes.words,
    p_whatsapp: yes.number ?? null,
  });
}

/** No error: sent. An error with seconds: it waits so long. An error alone: it is never tried again. */
export async function finishAlert(
  db: Db,
  alert: { alertId: string; error?: string; waitSeconds?: number },
): Promise<void> {
  await call(db, "finish_alert", {
    p_alert_id: alert.alertId,
    p_error: alert.error ?? null,
    p_wait_seconds: alert.waitSeconds ?? null,
  });
}

/** `url` is null for a PDF and for an answer the owner typed. */
export type AnswerSource = { title: string; url: string | null };
export type Outcome = "answered" | "not_found" | "limit_reached" | "ai_unavailable";

/** Which chat, always from the signed pass, never from the request. */
export type ChatIds = { accountId: string; botId: string; conversationId: string };

/** A new chat, or the one with `conversationId` when it is this visitor's and less than 24 hours old. */
export async function startConversation(
  db: Db,
  chat: {
    accountId: string;
    botId: string;
    visitorId: string;
    pageUrl: string | null;
    isPreview?: boolean;
    conversationId?: string;
  },
): Promise<{
  conversationId: string;
  /** The last 30, the oldest first. */
  history: {
    id: string;
    role: "visitor" | "bot";
    text: string;
    sources: AnswerSource[];
    /** Null for a question. */
    outcome: Outcome | null;
    createdAt: string;
  }[];
}> {
  const [row] = await call(db, "start_conversation", {
    p_account_id: chat.accountId,
    p_bot_id: chat.botId,
    p_visitor_id: chat.visitorId,
    p_page_url: chat.pageUrl,
    p_is_preview: chat.isPreview, // left out when undefined
    p_conversation_id: chat.conversationId,
  });
  if (!row) throw new DbError("NO_ANSWER", "start_conversation");
  return { conversationId: row.conversation_id, history: row.history as never };
}

export type BegunMessage = {
  questionId: number;
  /** The bot's name, and the business's. */
  name: string;
  storeName: string;
  /** As the owner saved them. Read them with readRules (shared/schemas/bot-settings). */
  rules: unknown;
  /** What the plan allows: en, hi, ta. */
  languages: string[];
  /** The 6 messages before this one, the oldest first. */
  recent: { role: "visitor" | "bot"; text: string }[];
  /** This month's messages. Null when they weren't looked at: a try-out, `saved` and `writing`. */
  used: number | null;
  limit: number | null;
} & (
  | {
      /** new: go on. writing: please wait. month_limit, day_limit: no AI, show the contact buttons. */
      state: "new" | "writing" | "month_limit" | "day_limit";
      answer: null;
    }
  | {
      /** This question has its answer already. */
      state: "saved";
      answer: { text: string; outcome: Outcome; counted: boolean; sources: AnswerSource[] };
    }
);

/**
 * Right after the speed limits. Saves the question once, and says what to do with it.
 * Raises NOT_FOUND (no such chat any more), BOT_NOT_FOUND (paused) or CHAT_TOO_LONG (30 questions).
 */
export async function beginMessage(
  db: Db,
  message: ChatIds & { clientMessageId: string; text: string },
): Promise<BegunMessage> {
  const [row] = await call(db, "begin_message", {
    p_account_id: message.accountId,
    p_bot_id: message.botId,
    p_conversation_id: message.conversationId,
    p_client_message_id: message.clientMessageId,
    p_text: message.text,
  });
  if (!row) throw new DbError("NO_ANSWER", "begin_message");
  return {
    state: row.state,
    questionId: row.question_id,
    answer: row.answer,
    name: row.name,
    storeName: row.store_name,
    rules: row.rules,
    languages: row.languages,
    recent: row.recent,
    used: row.used,
    limit: row.msg_limit,
  } as BegunMessage;
}

/** Right before the AI, not for a try-out. A question uses one message, however often it is sent. */
export async function useMessage(
  db: Db,
  { accountId, questionId }: { accountId: string; questionId: number },
): Promise<{ allowed: boolean; used: number; limit: number }> {
  const [row] = await call(db, "use_message", {
    p_account_id: accountId,
    p_question_id: questionId,
  });
  if (!row) throw new DbError("NO_ANSWER", "use_message");
  return { allowed: row.allowed, used: row.used, limit: row.msg_limit };
}

/** When the AI failed or didn't know. saveAnswer does it too, so this is for a try that can't save. */
export async function releaseMessage(
  db: Db,
  { accountId, questionId }: { accountId: string; questionId: number },
): Promise<void> {
  await call(db, "release_message", { p_account_id: accountId, p_question_id: questionId });
}

/**
 * Saves how a question ended, once. `saved` is false when another try was faster. Any outcome other than
 * `answered` gives the message back, so an answer that was cut short halfway is `answered`. `counted` is for the
 * visitor's `done` event. Undefined when the chat was deleted meanwhile.
 */
export async function saveAnswer(
  db: Db,
  answer: ChatIds & {
    questionId: number;
    text: string;
    outcome: Outcome;
    /** The sources of the pieces it was written from, the best first. */
    sourceIds?: string[];
    /** Whenever the AI was asked, also when it didn't know: it counts for the day. */
    model?: string;
    tokensIn?: number;
    tokensOut?: number;
    latencyMs?: number;
  },
): Promise<{ saved: boolean; counted: boolean; sources: AnswerSource[] } | undefined> {
  const [row] = await call(db, "save_answer", {
    p_account_id: answer.accountId,
    p_bot_id: answer.botId,
    p_conversation_id: answer.conversationId,
    p_question_id: answer.questionId,
    p_text: answer.text,
    p_outcome: answer.outcome,
    // Left out when undefined, so the database's own defaults count.
    p_source_ids: answer.sourceIds,
    p_model: answer.model,
    p_tokens_in: answer.tokensIn,
    p_tokens_out: answer.tokensOut,
    p_latency_ms: answer.latencyMs,
  });
  return row && { saved: row.saved, counted: row.counted, sources: row.sources as never };
}

/** all: every chat. lead: with an enquiry. unanswered: the bot didn't know something. */
export type ChatFilter = "all" | "lead" | "unanswered";
export type ListedChat = {
  id: string;
  /** Up to 200 letters. Null when the visitor only left their details. */
  firstQuestion: string | null;
  /** The last question, answer or enquiry. Exactly as the database says it: a Date would cut it short. */
  lastMessageAt: string;
  unansweredCount: number;
  hasLead: boolean;
};
/** Where the next 30 begin. */
export type ChatCursor = { lastMessageAt: string; id: string };

const chatsAtATime = 30; // list_chats gives one more, so that we know if there are older ones

/**
 * For the owner's browser, with their own sign-in: the only function here that isn't for a server. 30 chats, the
 * newest first. `older` is null when these are the last ones. Raises NOT_FOUND for a bot that isn't theirs.
 */
export async function listChats(
  db: Db,
  list: { botId: string; filter?: ChatFilter; search?: string; after?: ChatCursor },
  signal?: AbortSignal,
): Promise<{ chats: ListedChat[]; older: ChatCursor | null }> {
  const args: Args<"list_chats"> = {
    p_bot_id: list.botId,
    p_filter: list.filter ?? "all",
    p_search: list.search ?? "",
    p_before: list.after?.lastMessageAt ?? null,
    p_before_id: list.after?.id ?? null,
  };
  const rows = await call(db, "list_chats", args, signal);
  const chats = rows.slice(0, chatsAtATime).map((row) => ({
    id: row.id,
    firstQuestion: row.first_question,
    lastMessageAt: row.last_message_at,
    unansweredCount: row.unanswered_count,
    hasLead: row.has_lead,
  }));
  const last = chats.at(-1);
  const older = rows.length > chatsAtATime && last;
  return { chats, older: older ? { lastMessageAt: last.lastMessageAt, id: last.id } : null };
}

/**
 * Saves what the visitor typed in the form, once per chat: sent again, it takes the place of the first. A new one also
 * writes an email to the owner, so call alertsToQueue after it. Give it what leadRequest (shared/schemas/leads) gives. Raises NOT_FOUND (no such chat any more, or a try-out), BOT_NOT_FOUND
 * (paused) or TOO_SOON (5 times in this chat, or 100 new ones for this bot in 24 hours).
 */
export async function saveLead(
  db: Db,
  lead: ChatIds & {
    name: string | null;
    phone: string | null;
    email: string | null;
    consentText: string;
  },
): Promise<void> {
  await call(db, "save_lead", {
    p_account_id: lead.accountId,
    p_bot_id: lead.botId,
    p_conversation_id: lead.conversationId,
    p_name: lead.name,
    p_phone: lead.phone,
    p_email: lead.email,
    p_consent_text: lead.consentText,
  });
}

/** Deletes at most 200 old chats, and says how many. Call it again until it says 0. Twice at once does no harm. */
export function purgeExpiredHistory(db: Db): Promise<number> {
  return call(db, "purge_expired_history", {});
}

/** At most 100 files of removed PDFs, of all accounts, that can't arrive again: delete them for good. */
export function listExpiredFiles(db: Db): Promise<string[]> {
  return call(db, "list_expired_files", {});
}

/** Call it when these files are really gone. */
export async function forgetExpiredFiles(db: Db, { keys }: { keys: string[] }): Promise<void> {
  await call(db, "forget_expired_files", { p_file_keys: keys });
}
