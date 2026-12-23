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
): Promise<Functions[Name]["Returns"]> {
  const { data, error } = await db.rpc(name, args as never);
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

/** Only while no page is learned (HAS_PAGES). `host` has no https://. */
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

export async function replaceSourceChunks(
  db: Db,
  source: {
    sourceId: string;
    title: string | null;
    contentHash: string;
    embeddingModel: string;
    chunks: Piece[];
  },
): Promise<void> {
  await call(db, "replace_source_chunks", {
    p_source_id: source.sourceId,
    p_title: source.title,
    p_content_hash: source.contentHash,
    p_embedding_model: source.embeddingModel,
    p_chunks: pieces(source.chunks),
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
  pdf: { sourceId: string; reason: string | null; embeddingModel: string; chunks: Piece[] },
): Promise<boolean> {
  return call(db, "learn_pdf", {
    p_source_id: pdf.sourceId,
    p_reason: pdf.reason,
    p_embedding_model: pdf.embeddingModel,
    p_chunks: pieces(pdf.chunks),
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
