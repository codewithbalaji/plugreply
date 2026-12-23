/** The only code that calls Workers AI (docs/02). `generateAnswer` joins in phase 3. */
export type LearnAi = {
  /** One list of 1,024 numbers per text, in the same order. */
  embed(texts: string[]): Promise<number[][]>;
  /**
   * The text of a web page or PDF as Markdown. Cloudflare leaves out a page's `<header>` and
   * `<footer>`. `only` is a CSS selector for the parts to read instead.
   */
  toMarkdown(file: {
    name: string;
    type: string;
    bytes: ArrayBuffer;
    only?: string;
  }): Promise<string>;
};

export const embedModel = "@cf/baai/bge-m3";

/** The day's free AI is used up. Trying again today won't help. */
export class DailyLimitError extends Error {}

// Cloudflare takes 100 texts and 60,000 tokens a call. A letter is at most about half a token
// (packages/shared/src/chunks.ts), so this many letters is 50,000 tokens or less.
const textsPerCall = 50;
const lettersPerCall = 100_000;
const vectorLength = 1024;

// Describing pictures uses the day's free AI, and says nothing a customer asks about.
const noPictures = { images: { convert: false } };
const conversionOptions = (cssSelector?: string) => ({
  html: { ...noPictures, ...(cssSelector && { cssSelector }) },
  pdf: { ...noPictures, metadata: false },
});

/** The part of the `Ai` binding we use, so plain Node can stand in for it. */
type AiBinding = {
  run(model: typeof embedModel, input: { text: string[] }): Promise<unknown>;
  toMarkdown(
    file: { name: string; blob: Blob },
    options: { conversionOptions: ReturnType<typeof conversionOptions> },
  ): Promise<{ format: string; data?: string }>;
};

/** Runs one call. Cloudflare's own message may repeat the page's text, so we keep only its code. */
async function call<T>(ask: () => Promise<T>): Promise<T> {
  try {
    return await ask();
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const code = /^(?:[a-z]+: *)*(\d{3,4})\b/i.exec(message)?.[1];
    if (code === "3036" || /daily free allocation/i.test(message)) {
      throw new DailyLimitError("Workers AI: the day's free use is used up");
    }
    throw new Error(`Workers AI failed (${code ?? "no code"})`);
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

export function workersAi(binding: AiBinding): LearnAi {
  return {
    async embed(texts) {
      const vectors: number[][] = [];
      for (const text of batches(texts)) {
        const answer = await call(() => binding.run(embedModel, { text }));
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
      const result = await call(() =>
        binding.toMarkdown(file, { conversionOptions: conversionOptions(only) }),
      );
      if (typeof result?.data !== "string") {
        throw new Error("Workers AI couldn't turn the file into text");
      }
      return result.data;
    },
  };
}

/** The same over the web, for the evals: they run outside Cloudflare. */
export function restAi(accountId: string, token: string): LearnAi {
  async function post(path: string, body: string | FormData): Promise<unknown> {
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/${path}`,
      { method: "POST", headers: { Authorization: `Bearer ${token}` }, body },
    );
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
