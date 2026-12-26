import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env as bindings } from "cloudflare:workers";
import { vi } from "vitest";
import { createApp } from "../src/app";
import { env as local, type Settings } from "../src/env";
import type { SpeedLimits } from "../src/speed-limits";

/** The settings of dev, with made-up secrets: there localhost is nobody's website. */
export const dev: Settings = {
  ...local,
  APP_ENV: "dev",
  APP_URL: "https://app.example",
  SUPABASE_URL: "https://db.example",
  TURNSTILE_SITE_KEY: "0xSITEKEY",
  AI_ANSWER_MODEL: "@cf/google/gemma-4-26b-a4b-it",
};

export const ids = {
  bot: "11111111-1111-4111-8111-111111111111",
  account: "22222222-2222-4222-8222-222222222222",
  chat: "33333333-3333-4333-8333-333333333333",
  visitor: "44444444-4444-4444-8444-444444444444",
};

/** A key of its own for every test, because answers are saved for a minute. */
export const newKey = () => `pk_${crypto.randomUUID().replaceAll("-", "")}abcd`;
/**
 * Runs `work` inside one minute of the clock. The real counter on a computer starts again with each of them, not a
 * minute after the first request, and it doesn't hear a faked clock. So with less than 10 seconds left we wait.
 */
export async function inOneMinute(work: () => Promise<void>) {
  const left = 60_000 - (Date.now() % 60_000);
  if (left < 10_000) await new Promise((done) => setTimeout(done, left));
  const minute = () => Math.floor(Date.now() / 60_000);
  const start = minute();
  await work();
  if (minute() !== start) throw new Error("Too slow: a new minute started, and the count with it");
}
/** For a test with inOneMinute, which may wait 10 seconds first. */
export const withWaiting = { timeout: 30_000 };

/** The same for the speed limits. */
export const newIp = () => `10.${[1, 2, 3].map(() => Math.floor(Math.random() * 256)).join(".")}`;

export const botRow = {
  bot_id: ids.bot,
  account_id: ids.account,
  name: "Asha",
  store_name: "Kaveri Crafts",
  allowed_domains: ["yourshop.in", "blog.yourshop.in"],
  look: { color: "#112233", welcome: "Vanakkam!" },
  rules: { whatsappNumber: "+919876543210", contactEmail: "owner@yourshop.in" },
  languages: ["en"],
  status: "ready",
  show_powered_by: true,
};

/** What begin_message says about a new question. */
export const begunRow = {
  state: "new",
  question_id: 42,
  answer: null as unknown,
  name: "Asha",
  store_name: "Kaveri Crafts",
  rules: botRow.rules as unknown,
  languages: ["en"],
  recent: [] as { role: string; text: string }[],
  used: 7,
  msg_limit: 100,
};
const piece = {
  url: "https://yourshop.in/shipping",
  similarity: 0.7,
  keyword_match: false,
  score: 0.03,
};
export const shipping = {
  ...piece,
  chunk_id: 1,
  source_id: "aaaaaaaa-0000-4000-8000-000000000001",
  heading: "Shipping",
  content: "We deliver to Chennai in 3 to 5 days. Delivery costs ₹80.",
};
export const returns = {
  ...piece,
  chunk_id: 2,
  source_id: "aaaaaaaa-0000-4000-8000-000000000002",
  heading: "Returns",
  content: "Send a saree back within 7 days for a refund.",
};

const encoder = new TextEncoder();
/** One bit of an answer, as long as the real AI's: about 460 bytes. */
export const bit = (content: string) =>
  `data: ${JSON.stringify({ choices: [{ delta: { content } }], padding: "x".repeat(380) })}\n\n`;
export const ending = `data: ${JSON.stringify({
  choices: [{ delta: {}, finish_reason: "stop" }],
  usage: { prompt_tokens: 1900, completion_tokens: 40 },
})}\n\ndata: [DONE]\n\n`;

/** Cloudflare's own kind of stream. `write` ends when the worker has read it. */
export function aiStream() {
  const { readable, writable } = new IdentityTransformStream();
  const writer = writable.getWriter();
  return {
    readable,
    write: (text: string) => writer.write(encoder.encode(text)).catch(() => {}),
    close: () => writer.close().catch(() => {}),
    fail: () => writer.abort(new Error("priya@example.com")).catch(() => {}),
    /** Did the worker stop reading? */
    stopped: () =>
      writer.write(encoder.encode(" ")).then(
        () => false,
        () => true,
      ),
  };
}

/**
 * The AI binding. A text is an answer, word by word. What it throws reaches the worker as an error. `english`: its
 * reply when it is asked to put the question into English, for the second search.
 */
export function fakeBinding(
  answer: string | (() => unknown) = "We deliver to Chennai in 3 to 5 days. It costs ₹80.",
  embed: () => unknown = () => ({ data: [new Array(1024).fill(0.03)] }),
  english: string | (() => unknown) = "none",
) {
  type Input = { text?: string[]; messages?: { content: string }[]; max_tokens?: number };
  const asked: { model: string; input: Input }[] = [];
  const run = async (model: string, input: Input) => {
    asked.push({ model, input });
    if (model.includes("bge")) return embed();
    const reply = isInEnglish(input.messages) ? english : answer;
    if (typeof reply !== "string") return reply();
    const stream = aiStream();
    const words = reply.match(/\s*\S+\s*?/g) ?? [];
    stream.write(words.map(bit).join("") + ending).then(stream.close);
    return stream.readable;
  };
  return { asked, AI: { run } as unknown as Ai };
}

/** Is the AI asked for the question in English, and not for an answer? */
export const isInEnglish = (messages: { content: string }[] = []) =>
  Boolean(messages.at(-1)?.content.startsWith("<visitor_text>"));

/** What Supabase and Turnstile answer, by the end of the address. A test changes what it needs. */
export function fakeEdge(
  changes: Record<string, (body: never) => Response | Promise<Response>> = {},
) {
  const answers: typeof changes = {
    resolve_bot: () => Response.json([botRow]),
    mark_bot_seen: () => new Response(null, { status: 204 }),
    start_conversation: () => Response.json([{ conversation_id: ids.chat, history: [] }]),
    my_account_id: () => Response.json(ids.account),
    user: () => Response.json({ id: "owner" }),
    begin_message: () => Response.json([begunRow]),
    match_chunks: () => Response.json([shipping, returns]),
    use_message: () => Response.json([{ allowed: true, used: 8, msg_limit: 100 }]),
    release_message: () => new Response(null, { status: 204 }),
    save_answer: (body: { p_outcome: string; p_model?: string; p_source_ids?: string[] }) =>
      Response.json([
        {
          saved: true,
          counted: body.p_outcome === "answered" && body.p_model !== undefined,
          sources: body.p_source_ids
            ? [{ title: "Shipping", url: "https://yourshop.in/shipping" }]
            : [],
        },
      ]),
    save_lead: () => new Response(null, { status: 204 }),
    alerts_to_queue: () => Response.json([]),
    siteverify: () => Response.json({ success: true, hostname: "chat.example" }),
    ...changes,
  };
  const calls: {
    name: string;
    url: string;
    headers: Headers;
    body: Record<string, unknown>;
    signal?: AbortSignal | null;
  }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const name = url.split("/").at(-1) ?? "";
    const body = init.body ? JSON.parse(String(init.body)) : {};
    calls.push({ name, url, headers: new Headers(init.headers), body, signal: init.signal });
    const answer = answers[name];
    if (!answer) throw new Error(`Nobody expected ${url}`);
    return answer(body as never);
  });
  return { calls, to: (name: string) => calls.filter((call) => call.name === name) };
}

/** `host`: which of our addresses is asked. */
type Init = { headers?: Record<string, string>; body?: unknown; ip?: string; host?: string };
type Place = { settings?: Settings; limits?: SpeedLimits; AI?: Ai; LEARN_QUEUE?: unknown };

/** Sends one request. `finished` waits for what runs after the headers are sent. */
export async function open(path: string, init: Init = {}, place: Place = {}) {
  const { settings = dev, limits = bindings as SpeedLimits, ...more } = place;
  const context = createExecutionContext();
  const request = new Request(`https://${init.host ?? "chat.example"}${path}`, {
    method: init.body === undefined ? "GET" : "POST",
    headers: { "cf-connecting-ip": init.ip ?? newIp(), ...init.headers },
    body:
      typeof init.body === "string" || init.body === undefined
        ? init.body
        : JSON.stringify(init.body),
  });
  const response = await createApp(settings).fetch(request, { ...limits, ...more }, context);
  return { response, finished: () => waitOnExecutionContext(context) };
}
/** The same, and waits until everything is done. */
export async function send(path: string, init?: Init, place?: Place) {
  const { response, finished } = await open(path, init, place);
  await finished();
  return response;
}
export const errorCode = async (response: Response) =>
  (await response.json<{ error: { code: string } }>()).error.code;
