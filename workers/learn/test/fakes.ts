import { fakeAi } from "@plugreply/ai/testing";
import type { LearnMessage } from "@plugreply/shared/schemas/learning";
import { vi } from "vitest";
import { consume } from "../src/consume";
import type { Deps } from "../src/deps";

export const jobId = "11111111-1111-4111-8111-111111111111";
export const botId = "22222222-2222-4222-8222-222222222222";
const accountId = "33333333-3333-4333-8333-333333333333";

type Reply = { status?: number; type?: string; body?: BodyInit; headers?: Record<string, string> };
/** Pages by address without "https://". A text is a web page. */
export type Site = Record<string, string | Reply | (() => Response | Promise<Response>)>;

/** An internet with these pages. Every name leads to a public address unless `dns` says otherwise. */
export function fakeInternet(site: Site, dns: Record<string, string[]> = {}) {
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
  status: string;
  reason: string | null;
  contentHash: string | null;
  chunks: { heading: string | null; content: string; tokenCount: number; embedding: number[] }[];
};

/** The parts of the database functions' rules that the Worker depends on. */
export function fakeDatabase(websiteUrl = "https://priya.example.in", maxPages = 50) {
  const job = { status: "queued", error: "", detail: "", total: 0, done: 0, skipped: 0, failed: 0 };
  const sources = new Map<string, Source>();
  const names: string[] = [];
  let nextId = 1;
  const addSource = (url: string, more: Partial<Source> = {}) => {
    const sourceId = `44444444-4444-4444-8444-${String(nextId++).padStart(12, "0")}`;
    const source: Source = {
      sourceId,
      url,
      title: null,
      jobId,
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
        for (const { url } of open) addSource(url);
        for (const { url } of blocked) {
          addSource(url, { jobId: null, status: "skipped", reason: "blocked" });
        }
        Object.assign(job, {
          status: "running",
          total: open.length + blocked.length,
          skipped: blocked.length,
        });
      }
      return [...sources.values()].filter((s) => s.jobId === jobId);
    }),
    failJob: vi.fn<Deps["store"]["failJob"]>(async ({ error, detail }) => {
      if (!["queued", "running"].includes(job.status)) return;
      Object.assign(job, { status: "failed", error, detail: detail ?? "" });
      for (const source of sources.values()) source.jobId = null;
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
      const { title, contentHash, chunks } = input;
      Object.assign(source, { title, contentHash, chunks, status: "learned", reason: null });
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
      job[outcome as "done" | "skipped" | "failed"]++;
      if (job.done + job.skipped + job.failed < job.total) return false;
      job.status = "done";
      return true;
    }),
  };
  return { store: store as unknown as Deps["store"], job, sources, names, addSource };
}

/** A Worker with a fake internet, database, AI and queue. */
export function setUp(site: Site, options: { websiteUrl?: string; maxPages?: number } = {}) {
  const internet = fakeInternet(site);
  const database = fakeDatabase(options.websiteUrl, options.maxPages);
  const sent: { body: LearnMessage; delaySeconds?: number }[] = [];
  const sendBatch = vi.fn(async (messages: Iterable<MessageSendRequest<LearnMessage>>) => {
    sent.push(...messages);
  });
  const deps: Deps = {
    store: database.store,
    ai: fakeAi(),
    queue: { sendBatch } as unknown as Deps["queue"],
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
  return { ...database, internet, sent, sendBatch, deps, deliver, drain };
}

export const discoverMessage = { type: "discover", jobId };
export const text = (words: string) =>
  `<head><title>Page</title></head><h1>Page</h1><p>${words}</p>`;
