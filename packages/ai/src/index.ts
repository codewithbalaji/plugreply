import { type NotesAi, notesInput, notesModel, readWhole } from "./find-notes";

/** The only code that calls Workers AI (docs/02). */
export type LearnAi = {
  /** One list of 1,024 numbers per text, in the same order. Fails at `until`, in ms like Date.now(), or after 2 minutes a call. */
  embed(texts: string[], until?: number): Promise<number[][]>;
  /**
   * The text of a web page or PDF as Markdown. Cloudflare leaves out a page's `<header>` and
   * `<footer>`. `only` is a CSS selector for the parts to read instead. Fails after 2 minutes.
   */
  toMarkdown(file: {
    name: string;
    type: string;
    bytes: ArrayBuffer;
    only?: string;
  }): Promise<string>;
};

export const embedModel = "@cf/baai/bge-m3";

const noThinking = {
  chat_template_kwargs: { enable_thinking: false },
  stream_options: { include_usage: true },
};
/** The AIs that may write answers, and what each needs to not think first: that costs time and tokens. */
export const answerModels = {
  "@cf/google/gemma-4-26b-a4b-it": noThinking,
  "@cf/zai-org/glm-4.7-flash": noThinking,
  // It always thinks a little, and that counts as part of its answer.
  "@cf/openai/gpt-oss-20b": {
    reasoning_effort: "low",
    stream_options: { include_usage: true },
    max_tokens: 1000,
  },
  "@cf/aisingapore/gemma-sea-lion-v4-27b-it": {},
};
export type AnswerModel = keyof typeof answerModels;

export type AnswerRequest = {
  model: AnswerModel;
  messages: { role: "system" | "user" | "assistant"; content: string }[];
  /** Longer than this fails. Left out: as long as an answer may be. */
  maxTokens?: number;
  /** An answer that isn't complete by then breaks off. In ms, like Date.now(). */
  until?: number;
  /**
   * Only in a Worker: Cloudflare collects about 0.3 seconds of the AI's stream before our code runs again.
   * Waking up for every bit of a word takes too much computing time (plans/phase-3-answer-visitors.md, step 1).
   */
  inBatches?: boolean;
};
/** `usage` is there once `text` has been read to its end, if the AI told it. */
export type AiAnswer = {
  text: AsyncIterable<string>;
  usage?: { tokensIn: number; tokensOut: number };
  /** Tells the AI to stop, also while `text` waits for more. */
  stop(): void;
};
export type AnswerAi = {
  /**
   * The answer in small pieces of text, without what the AI thinks. Fails when nothing comes for
   * 15 seconds, and when the AI breaks off, also in the middle.
   */
  generateAnswer(request: AnswerRequest): Promise<AiAnswer>;
};

/** The day's free AI is used up. Trying again today won't help. */
export class DailyLimitError extends Error {}
export const usedUpToday = "Workers AI: the day's free use is used up";

// Cloudflare takes 100 texts and 60,000 tokens a call. A letter is at most about half a token
// (packages/shared/src/chunks.ts), so this many letters is 50,000 tokens or less.
const textsPerCall = 50;
const lettersPerCall = 100_000;
const vectorLength = 1024;
// Three short sentences in Tamil are about 300.
const answerTokens = 500;
const longestWait = 15_000;
const usageWait = 1_000;
/** While learning nobody waits, but a call that hangs would hold the queue. */
const longestLearning = 120_000;
const batchMs = 300;
const firstBatch = 2_000; // about 4 bits of a word
const biggestBatch = 8_000; // when a quick AI gets slow, 3 bits a second, this takes 6 seconds and not 23

// Describing pictures uses the day's free AI, and says nothing a customer asks about.
const noPictures = { images: { convert: false } };
const conversionOptions = (cssSelector?: string) => ({
  html: { ...noPictures, ...(cssSelector && { cssSelector }) },
  pdf: { ...noPictures, metadata: false },
});

/** The part of the `Ai` binding we use, so plain Node can stand in for it. */
type AiBinding = {
  run(model: typeof embedModel | AnswerModel, input: object): Promise<unknown>;
  toMarkdown(
    file: { name: string; blob: Blob },
    options: { conversionOptions: ReturnType<typeof conversionOptions> },
  ): Promise<{ format: string; data?: string }>;
};

/** Cloudflare's own message may repeat the page's text or the question, so we keep only its code. */
function cleanError(message: string): Error {
  const code = /^(?:[a-z]+: *)*(\d{3,4})\b/i.exec(message)?.[1];
  if (code === "3036" || /daily free allocation/i.test(message)) {
    return new DailyLimitError(usedUpToday);
  }
  return new Error(`Workers AI failed (${code ?? "no code"})`);
}

async function call<T>(ask: () => Promise<T>): Promise<T> {
  try {
    return await ask();
  } catch (error) {
    throw cleanError(error instanceof Error ? error.message : "");
  }
}

function before<T>(deadline: number, work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Workers AI is too slow")),
      Math.max(0, deadline - Date.now()),
    );
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/** One part of the stream. The models don't agree on its shape. */
type StreamPart = {
  response?: string | number | null; // a number when the text is only digits
  choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
  error?: { code?: number; message?: string } | string;
  errors?: { code?: number; message?: string }[];
  // Straight in the part, when the whole event is an error.
  code?: number;
  message?: string;
};

function readPart(data: string): StreamPart {
  let part: StreamPart | null = null;
  try {
    part = JSON.parse(data);
  } catch {} // its own error repeats the text
  if (typeof part !== "object" || part === null) throw new Error("Workers AI sent a broken stream");
  const isError = part.message !== undefined && !part.choices && part.response === undefined;
  const error = part.errors?.[0] ?? part.error ?? (isError ? part : undefined);
  if (error) {
    throw cleanError(typeof error === "string" ? error : `${error.code ?? ""}: ${error.message}`);
  }
  return part;
}

const thinkingMarks = [
  ["<think>", "</think>"],
  ["<|channel>", "<channel|>"],
  ["<|channel|>analysis", "<|channel|>final<|message|>"],
] as const;

/** Leaves out what the AI thinks before its answer, for a model that puts it in the same text. */
function withoutThinking(): (text: string) => string {
  let held = "";
  let answering = false;
  return (text) => {
    if (answering) return text;
    held += text;
    for (;;) {
      const start = held.trimStart();
      const marks = thinkingMarks.find(([open]) => start.startsWith(open));
      if (!marks) {
        // It may still become a mark, or nothing has come yet.
        if (thinkingMarks.some(([open]) => open.startsWith(start))) return "";
        answering = true;
        return held;
      }
      const end = start.indexOf(marks[1]);
      if (end < 0) return "";
      held = start.slice(end + marks[1].length);
    }
  };
}

type Read = { done: boolean; value?: Uint8Array };
type Reader = { read(): Promise<Read>; cancel(): Promise<void> };
/** Cloudflare's own addition. The evals use Node's types, which don't know it. */
type BatchReader = {
  readAtLeast(bytes: number, buffer: Uint8Array): Promise<Read>;
  cancel(): Promise<void>;
};

/**
 * Waiting between two reads doesn't collect anything: Cloudflare gives one bit for each read, however many
 * have come. Only a number of bytes does. What the AI sent in the last batch says how many come in batchMs, so
 * a slow AI gets small batches. If it stops all of a sudden, up to batchMs of its text waits with it.
 */
function openReader(stream: ReadableStream<Uint8Array>, inBatches = false): Reader {
  if (!inBatches) return stream.getReader();
  const reader = stream.getReader({ mode: "byob" }) as unknown as BatchReader;
  let buffer: ArrayBufferLike = new ArrayBuffer(2 * biggestBatch);
  let bytes = firstBatch;
  let last: number | undefined; // the first batch has the AI's own waiting in it
  return {
    async read() {
      const read = await reader.readAtLeast(bytes, new Uint8Array(buffer));
      if (read.value) buffer = read.value.buffer; // the same memory again for the next read
      const now = Date.now();
      if (last !== undefined) {
        const inTime = ((read.value?.length ?? 0) * batchMs) / Math.max(1, now - last);
        // At most double: two bits that came together look like a very quick AI.
        bytes = Math.max(1, Math.round(Math.min(biggestBatch, 2 * bytes, inTime)));
      }
      last = now;
      return read;
    },
    cancel: () => reader.cancel(),
  };
}

async function* readAnswer(
  reader: Reader,
  nextDeadline: () => number,
  firstDeadline: number,
  maxTokens: number,
  onUsage: (usage: AiAnswer["usage"]) => void,
): AsyncGenerator<string, void, undefined> {
  const decoder = new TextDecoder(); // keeps the first half of a letter until the rest comes
  const answerOnly = withoutThinking();
  let deadline = firstDeadline;
  let line = "";
  let ended = false;
  let tooLong = false;
  let refused = false;
  try {
    for (let done = false; !done; ) {
      const read = await before(
        deadline,
        call(() => reader.read()),
      ).catch((error): Read => {
        if (ended) return { done: true }; // only its tokens didn't come
        throw error;
      });
      done = read.done;
      line += decoder.decode(read.value, { stream: !done });
      if (done) line += "\n";
      const lines = line.split("\n");
      line = lines.pop() ?? "";
      let text = "";
      let problem: unknown;
      for (const one of lines) {
        if (!one.startsWith("data:")) continue;
        const data = one.slice(5).trim();
        if (!data) continue;
        if (data === "[DONE]") {
          ended = done = true; // the connection may stay open
          break;
        }
        let part: StreamPart;
        try {
          part = readPart(data);
        } catch (error) {
          problem = error; // after the text that came before it
          break;
        }
        const choice = part.choices?.[0];
        const content = choice?.delta?.content ?? part.response;
        if (typeof content === "string" || typeof content === "number") text += content;
        if (choice?.finish_reason) ended = true;
        if (choice?.finish_reason === "length") tooLong = true;
        if (choice?.finish_reason === "content_filter") refused = true;
        if (part.usage) {
          const { prompt_tokens = 0, completion_tokens = 0 } = part.usage;
          onUsage({ tokensIn: prompt_tokens, tokensOut: completion_tokens });
          if (completion_tokens >= maxTokens) tooLong = true;
        }
      }
      const shown = answerOnly(text);
      if (shown) {
        yield shown;
        deadline = nextDeadline();
      }
      if (problem) throw problem;
      if (ended) deadline = Math.min(deadline, Date.now() + usageWait);
    }
    if (tooLong) throw new Error("Workers AI's answer was too long");
    if (!ended || refused) throw new Error("Workers AI broke off");
  } finally {
    reader.cancel().catch(() => {}); // the reader may have left early
  }
}

function batches(texts: string[]): string[][] {
  const all: string[][] = [];
  let letters = 0;
  for (const text of texts) {
    letters += text.length;
    const last = all.at(-1);
    if (last && last.length < textsPerCall && letters <= lettersPerCall) {
      last.push(text);
    } else {
      all.push([text]);
      letters = text.length;
    }
  }
  return all;
}

export function workersAi(binding: AiBinding): LearnAi & AnswerAi & NotesAi {
  return {
    async embed(texts, until) {
      const vectors: number[][] = [];
      for (const text of batches(texts)) {
        const answer = await before(
          until ?? Date.now() + longestLearning,
          call(() => binding.run(embedModel, { text })),
        );
        const data = (answer as { data?: number[][] } | undefined)?.data;
        if (data?.length !== text.length || data.some((v) => v?.length !== vectorLength)) {
          throw new Error("Workers AI sent back the wrong number of embeddings");
        }
        vectors.push(...data);
      }
      return vectors;
    },
    async toMarkdown({ name, type, bytes, only }) {
      const file = { name, blob: new Blob([bytes], { type }) };
      const result = await before(
        Date.now() + longestLearning,
        call(() => binding.toMarkdown(file, { conversionOptions: conversionOptions(only) })),
      );
      if (typeof result?.data !== "string") {
        throw new Error("Workers AI couldn't turn the file into text");
      }
      return result.data;
    },
    async generateAnswer({
      model,
      messages,
      maxTokens,
      until = Number.POSITIVE_INFINITY,
      inBatches,
    }) {
      const input = {
        messages,
        stream: true,
        temperature: 0,
        max_tokens: answerTokens,
        ...answerModels[model],
        ...(maxTokens && { max_tokens: maxTokens }),
      };
      const nextDeadline = () => Math.min(Date.now() + longestWait, until);
      const deadline = nextDeadline();
      const running = call(() => binding.run(model, input));
      const stream = await before(deadline, running).catch((error) => {
        // An answer that comes after all would go on using the day's free AI.
        running
          .then((late) => (late instanceof ReadableStream ? late.cancel() : undefined))
          .catch(() => {});
        throw error;
      });
      if (!(stream instanceof ReadableStream)) throw new Error("Workers AI didn't send a stream");
      const reader = openReader(stream, inBatches);
      const stop = () => {
        reader.cancel().catch(() => {});
      };
      const reading = readAnswer(reader, nextDeadline, deadline, input.max_tokens, (usage) => {
        answer.usage = usage;
      });
      // A generator that waits or never started doesn't hear "return", so we stop the AI ourselves.
      const iterator: AsyncIterator<string> = {
        next: () => reading.next(),
        return: () => {
          stop();
          return reading.return();
        },
      };
      const answer: AiAnswer = { text: { [Symbol.asyncIterator]: () => iterator }, stop };
      return answer;
    },
    async findNotes({ messages, until = Date.now() + 60_000 }) {
      const running = call(() => binding.run(notesModel, notesInput(messages)));
      const { reply, usage } = readWhole(await before(until, running));
      return { reply: withoutThinking()(reply), usage };
    },
  };
}

/** The same over the web, for the evals: they run outside Cloudflare. */
export function restAi(accountId: string, token: string): LearnAi & AnswerAi & NotesAi {
  async function post(path: string, body: string | FormData): Promise<unknown> {
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/${path}`,
      { method: "POST", headers: { Authorization: `Bearer ${token}` }, body },
    );
    if (response.ok && response.headers.get("Content-Type")?.startsWith("text/event-stream")) {
      return response.body;
    }
    const answer = (await response.json().catch(() => undefined)) as
      | { success?: boolean; result?: unknown; errors?: { code: number; message: string }[] }
      | undefined;
    if (!response.ok || !answer?.success) {
      const error = answer?.errors?.[0];
      throw new Error(error ? `${error.code}: ${error.message}` : `${response.status}`);
    }
    return answer.result;
  }

  return workersAi({
    run: (model, input) => post(`run/${model}`, JSON.stringify(input)),
    async toMarkdown({ name, blob }, options) {
      const form = new FormData();
      form.append("files", blob, name);
      form.append("conversionOptions", JSON.stringify(options.conversionOptions));
      const [result] = (await post("tomarkdown", form)) as { format: string; data?: string }[];
      return result ?? { format: "error" };
    },
  });
}
