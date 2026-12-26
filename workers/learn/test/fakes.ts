import { fakeAi } from "@bellreply/ai/testing";
import type { Alert } from "@bellreply/db/functions";
import type { LearnMessage } from "@bellreply/shared/schemas/learning";
import { vi } from "vitest";
import schema from "../../../packages/db/supabase/schemas/knowledge.sql?raw";
import { consume } from "../src/consume";
import type { Deps } from "../src/deps";
import { fakeSendEmail, type SendEmail } from "../src/send-email";

export const jobId = "11111111-1111-4111-8111-111111111111";
export const botId = "22222222-2222-4222-8222-222222222222";
const accountId = "33333333-3333-4333-8333-333333333333";
/** After these a PDF's file goes. Read from fail_pdf, which alone decides it. */
const finalReasons = [
  ...(schema.match(/p_reason in \((.+)\) then/)?.[1] ?? "").matchAll(/\w+/g),
].map(String);
if (finalReasons.length === 0) throw new Error("fail_pdf has no list of reasons");

type Reply = { status?: number; type?: string; body?: BodyInit; headers?: Record<string, string> };
/** Pages by address without "https://". A text is a web page. */
export type Site = Record<string, string | Reply | (() => Response | Promise<Response>)>;

/** An internet with these pages. Every name leads to a public address unless `dns` says otherwise. */
export function fakeInternet(
  site: Site,
  dns: Record<string, string[]> = {},
  door: (visit: number) => Response | undefined = () => undefined,
) {
  const visits: string[] = [];
  const headers: Headers[] = [];
  let requests = 0;
  const fakeFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    requests++;
    init?.signal?.throwIfAborted();
    const url = new URL(String(input));
    if (url.hostname === "cloudflare-dns.com") {
      const isA = url.searchParams.get("type") === "A";
      const found = dns[url.searchParams.get("name") ?? ""] ?? ["93.184.216.34"];
      const data = found.filter((ip) => ip.includes(":") !== isA);
      return Response.json({
        Status: 0,
        Answer: data.map((ip) => ({ type: isA ? 1 : 28, data: ip })),
      });
    }
    visits.push(url.href);
    headers.push(new Headers(init?.headers));
    const refusal = door(visits.length);
    if (refusal) return refusal;
    const reply = site[url.host + url.pathname + url.search];
    if (typeof reply === "function") return reply();
    if (reply === undefined) return new Response("Not found", { status: 404 });
    const {
      status,
      type,
      body,
      headers: more,
    } = typeof reply === "string" ? { body: reply } : (reply as Reply);
    return new Response(body ?? null, {
      status: status ?? 200,
      headers: { "content-type": type ?? "text/html; charset=utf-8", ...more },
    });
  };
  return {
    fetch: vi.fn(fakeFetch) as unknown as typeof fetch,
    visits,
    headers,
    get requests() {
      return requests;
    },
  };
}

type Source = {
  sourceId: string;
  url: string;
  title: string | null;
  jobId: string | null;
  /** Tried before and couldn't be used: goes behind the others. */
  tried: boolean;
  status: string;
  reason: string | null;
  contentHash: string | null;
  chunks: { heading: string | null; content: string; tokenCount: number; embedding: number[] }[];
  /** The notes to a chatbot that the owner sees. */
  leftOut?: string[];
};

type Faq = {
  question: string;
  answer: string;
  status: string;
  reason: string | null;
  /** What the search finds. */
  learned: string | null;
};

type Pdf = {
  title: string;
  /** Nothing needs its file any more. */
  isFinished?: boolean;
  status: string;
  reason: string | null;
  /** What the search finds. */
  chunks: Source["chunks"];
  leftOut?: string[];
};

type FakeAlert = Alert & {
  status: string;
  error: string | null;
  tryAfter: number;
  queuedAt?: number;
};

/** The parts of the database functions' rules that the Worker depends on. */
export function fakeDatabase(websiteUrl = "https://priya.example.in", maxPages = 50) {
  const job = {
    status: "queued",
    error: "",
    detail: "",
    total: 0,
    done: 0,
    skipped: 0,
    failed: 0,
    refusals: 0,
    pauses: 0,
    pausedUntil: null as number | null,
  };
  const clock = { seconds: 0 };
  const isActive = () => ["queued", "running"].includes(job.status);
  const end = (status: string, error = "", detail = "") =>
    Object.assign(job, { status, error, detail, pausedUntil: null });
  const sources = new Map<string, Source>();
  const names: string[] = [];
  /** The answers the owner typed. */
  const faqs = new Map<string, Faq>();
  /** The PDFs the owner uploaded. Their file key is their id. */
  const pdfs = new Map<string, Pdf>();
  /** The emails to the owner. The database gives each out once in 10 minutes. */
  const alerts = new Map<string, FakeAlert>();
  const isWaiting = ({ status, tryAfter }: FakeAlert) =>
    status === "pending" && tryAfter <= clock.seconds;
  let nextId = 1;
  const addSource = (url: string, more: Partial<Source> = {}) => {
    const sourceId = `44444444-4444-4444-8444-${String(nextId++).padStart(12, "0")}`;
    const source: Source = {
      sourceId,
      url,
      title: null,
      jobId,
      tried: false,
      status: "pending",
      reason: null,
      contentHash: null,
      chunks: [],
      ...more,
    };
    sources.set(sourceId, source);
    return source;
  };
  const find = (sourceId: string) => {
    const source = sources.get(sourceId);
    if (!source) throw Object.assign(new Error("NOT_FOUND"), { code: "NOT_FOUND" });
    return source;
  };
  const store = {
    getJob: async () => ({
      jobId,
      accountId,
      botId,
      type: "learn_site",
      status: job.status,
      websiteUrl,
      updatedAt: "2026-12-22T10:00:00Z",
    }),
    addSources: vi.fn<Deps["store"]["addSources"]>(async ({ pages }) => {
      if (job.total === 0) {
        const open = pages.filter((p) => !p.blocked).slice(0, maxPages);
        const blocked = pages.filter((p) => p.blocked);
        const known = [...sources.values()];
        for (const { url } of open) {
          const old = known.find((source) => source.url === url);
          if (old?.status === "learned") continue;
          sources.delete(old?.sourceId ?? "");
          const tried = !!old && (old.tried || old.reason !== "stopped");
          addSource(url, { tried: tried && url !== open[0]?.url });
        }
        for (const { url } of blocked) {
          addSource(url, { jobId: null, status: "skipped", reason: "blocked" });
        }
        Object.assign(job, {
          status: "running",
          total: blocked.length + [...sources.values()].filter((s) => s.jobId === jobId).length,
          skipped: blocked.length,
        });
      }
      return [...sources.values()]
        .filter((s) => s.jobId === jobId)
        .sort((a, b) => Number(a.tried) - Number(b.tried));
    }),
    failJob: vi.fn<Deps["store"]["failJob"]>(async ({ error, detail }) => {
      if (!isActive()) return;
      end("failed", error, detail ?? "");
      for (const source of sources.values()) {
        if (source.jobId && source.status === "pending") {
          Object.assign(source, { status: "failed", reason: "stopped" });
        }
        source.jobId = null;
      }
    }),
    getRound: async () =>
      isActive()
        ? {
            round: job.pauses,
            secondsLeft:
              job.pausedUntil === null ? null : Math.max(job.pausedUntil - clock.seconds, 0),
          }
        : undefined,
    pauseJob: vi.fn<Deps["store"]["pauseJob"]>(async ({ round, seconds, sourceId }) => {
      if (!isActive() || job.pauses !== round) return null;
      const source = sources.get(sourceId ?? "");
      if (source && job.refusals > 0) source.tried = true;
      if (++job.refusals >= 4 || round >= 6 || seconds > 300) {
        await store.failJob({ jobId, error: "refused" });
        return null;
      }
      const wait = Math.max(seconds, 60 * 2 ** (job.refusals - 1));
      job.pauses++;
      job.pausedUntil = clock.seconds + wait;
      return wait;
    }),
    resumeJob: vi.fn<Deps["store"]["resumeJob"]>(async ({ round }) => {
      if (!isActive() || job.pauses !== round || job.pausedUntil === null) return false;
      job.pausedUntil = null;
      return true;
    }),
    nameBusiness: async ({ name }: { name: string }) => void names.push(name),
    getSource: async ({ sourceId }: { sourceId: string }) => {
      const source = sources.get(sourceId);
      return source && { ...source, accountId, botId, type: "page", websiteUrl };
    },
    replaceSourceChunks: vi.fn<Deps["store"]["replaceSourceChunks"]>(async (input) => {
      const source = find(input.sourceId);
      if (source.reason === "removed") {
        throw Object.assign(new Error("REMOVED"), { code: "REMOVED" });
      }
      const { contentHash, chunks, leftOut } = input;
      const title = input.title ?? source.title;
      Object.assign(source, { title, contentHash, chunks, leftOut });
      Object.assign(source, { status: "learned", reason: null });
    }),
    getFaq: vi.fn<Deps["store"]["getFaq"]>(async ({ sourceId }) => {
      const faq = faqs.get(sourceId);
      if (!faq) return;
      const { question, answer, status, reason } = faq;
      return { question, answer, isLearned: status === "learned" && reason === null };
    }),
    learnFaq: vi.fn<Deps["store"]["learnFaq"]>(async ({ sourceId, question, answer }) => {
      const faq = faqs.get(sourceId);
      if (faq?.question !== question || faq.answer !== answer) return false;
      Object.assign(faq, { status: "learned", reason: null, learned: answer });
      return true;
    }),
    failFaq: vi.fn<Deps["store"]["failFaq"]>(async ({ sourceId, reason }) => {
      const faq = faqs.get(sourceId);
      if (!faq || (faq.status === "learned" && faq.reason === null)) return false;
      Object.assign(faq, { status: faq.learned === null ? "failed" : "learned", reason });
      return true;
    }),
    getPdf: async ({ sourceId }: { sourceId: string }) => {
      const pdf = pdfs.get(sourceId);
      const { title, status } = pdf ?? {};
      if (!title) return;
      return {
        fileKey: pdf?.isFinished ? null : sourceId,
        title,
        isLearned: status === "learned",
      };
    },
    learnPdf: vi.fn<Deps["store"]["learnPdf"]>(async (input) => {
      const { sourceId, reason, chunks, leftOut } = input;
      const pdf = pdfs.get(sourceId);
      if (!pdf) return false;
      Object.assign(pdf, { status: "learned", reason, chunks, leftOut, isFinished: true });
      return true;
    }),
    failPdf: vi.fn<Deps["store"]["failPdf"]>(async ({ sourceId, reason }) => {
      const pdf = pdfs.get(sourceId);
      if (!pdf || pdf.status === "learned" || pdf.isFinished) return false;
      const isFinished = finalReasons.includes(reason);
      Object.assign(pdf, { status: "failed", reason, isFinished });
      return true;
    }),
    setSourceStatus: vi.fn<Deps["store"]["setSourceStatus"]>(async (input) => {
      const source = find(input.sourceId);
      if (source.reason === "removed") return;
      source.reason = input.reason ?? null;
      if (input.status === "skipped") source.chunks = [];
      source.status = source.chunks.length > 0 ? "learned" : input.status;
    }),
    finishJobStep: vi.fn<Deps["store"]["finishJobStep"]>(async ({ sourceId, outcome }) => {
      const source = find(sourceId);
      if (source.jobId !== jobId) return false;
      source.jobId = null;
      job[outcome === "refused" ? "failed" : outcome]++;
      if (outcome === "refused") job.refusals++;
      const answered = ["gone", "other_site", "not_a_page", "too_big", "no_text"];
      if (
        job.pausedUntil === null &&
        (outcome === "done" || answered.includes(source.reason ?? ""))
      ) {
        job.refusals = 0;
      }
      if (job.done + job.skipped + job.failed < job.total) {
        if (outcome !== "refused" || job.refusals < 4) return false;
        await store.failJob({ jobId, error: "refused" });
        return true;
      }
      end("done");
      return true;
    }),
    alertsToQueue: vi.fn<Deps["store"]["alertsToQueue"]>(async () => {
      const free = [...alerts].filter(
        ([, alert]) => isWaiting(alert) && (alert.queuedAt ?? -600) <= clock.seconds - 600,
      );
      for (const [, alert] of free) alert.queuedAt = clock.seconds;
      return free.map(([id]) => id);
    }),
    claimAlert: vi.fn<Deps["store"]["claimAlert"]>(async ({ alertId }) => {
      const alert = alerts.get(alertId);
      if (alert?.status !== "pending") return;
      if (!isWaiting(alert)) return { waitSeconds: alert.tryAfter - clock.seconds };
      alert.attempts++;
      alert.tryAfter = clock.seconds + 5 * 60;
      const { status, error, tryAfter, queuedAt, ...email } = alert;
      return email;
    }),
    finishAlert: vi.fn<Deps["store"]["finishAlert"]>(async ({ alertId, error, waitSeconds }) => {
      const alert = alerts.get(alertId);
      if (alert?.status !== "pending") return;
      alert.error = error ?? null;
      if (!error) alert.status = "sent";
      else if (waitSeconds === undefined) alert.status = "failed";
      alert.tryAfter = clock.seconds + (waitSeconds ?? 0);
    }),
  };
  /** The owner starts again. */
  const nextRun = () =>
    Object.assign(
      job,
      { status: "queued", error: "", total: 0, done: 0, skipped: 0, failed: 0 },
      {
        refusals: 0,
        pauses: 0,
        pausedUntil: null,
      },
    );
  const kit = { job, clock, sources, faqs, pdfs, alerts, names, addSource, nextRun };
  return { ...kit, store: store as unknown as Deps["store"] };
}

/** A Worker with a fake internet, database, AI and queue. */
export function setUp(
  site: Site,
  options: {
    websiteUrl?: string;
    maxPages?: number;
    /** Decides before every visit whether the website lets us in. */
    door?: (visit: number, seconds: number) => Response | undefined;
  } = {},
) {
  const internet = fakeInternet(site, {}, (visit) => options.door?.(visit, database.clock.seconds));
  const database = fakeDatabase(options.websiteUrl, options.maxPages);
  const sent: { body: LearnMessage; delaySeconds?: number }[] = [];
  const sendBatch = vi.fn(async (messages: Iterable<MessageSendRequest<LearnMessage>>) => {
    sent.push(...messages);
  });
  /** The files that were uploaded, by key. */
  const stored = new Map<string, Uint8Array<ArrayBuffer>>();
  const deps: Deps = {
    store: database.store,
    ai: fakeAi(),
    files: {
      open: async (key) => stored.get(key)?.slice().buffer,
      remove: vi.fn(async (keys) => {
        for (const key of keys) stored.delete(key);
      }),
    },
    queue: { sendBatch } as unknown as Deps["queue"],
    sendEmail: vi.fn<SendEmail>(fakeSendEmail),
    visits: {
      fetch: internet.fetch,
      appUrl: "https://app.example",
      wait: async () => {},
      timeoutMs: 200,
    },
  };
  /** Delivers one message and says whether the queue would send it again. */
  async function deliver(body: unknown, attempts = 1, queue = "learn-pages") {
    const message = { body, attempts, ack: vi.fn(), retry: vi.fn() };
    await consume({ queue, messages: [message] } as unknown as MessageBatch, deps);
    if (message.ack.mock.calls.length + message.retry.mock.calls.length !== 1) {
      throw new Error("A message must be closed or tried again, once");
    }
    return message.ack.mock.calls.length === 1 ? "closed" : "again";
  }
  /** Delivers everything that is waiting in the queue. */
  async function drain() {
    for (const { body } of sent.splice(0)) await deliver(body);
  }
  /** The whole run on a clock: every message on its time, and again when it fails, as the queue does. */
  async function runAll(first: LearnMessage = { type: "discover", jobId }) {
    const waiting = [{ body: first, at: database.clock.seconds, attempts: 1 }];
    for (let message = waiting.shift(); message; message = waiting.shift()) {
      const { body, attempts } = message;
      database.clock.seconds = message.at;
      const isDead = attempts > 4;
      if (
        (await deliver(body, isDead ? 1 : attempts, isDead ? "learn-dlq" : undefined)) === "again"
      ) {
        if (isDead) throw new Error("A dead message failed");
        waiting.push({ body, at: message.at + 10 * attempts, attempts: attempts + 1 });
      }
      for (const { body, delaySeconds = 0 } of sent.splice(0)) {
        waiting.push({ body, at: message.at + delaySeconds, attempts: 1 });
      }
      waiting.sort((a, b) => a.at - b.at);
    }
  }
  return { ...database, stored, internet, sent, sendBatch, deps, deliver, drain, runAll };
}

export const discoverMessage = { type: "discover", jobId };
export const text = (words: string) =>
  `<head><title>Page</title></head><h1>Page</h1><p>${words}</p><p>Open every day from ten to six, also on Sundays and holidays.</p>`;
