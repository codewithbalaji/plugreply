import { afterEach, expect, test, vi } from "vitest";
import { type AnswerModel, answerModels, DailyLimitError, restAi, workersAi } from "./index";
import { fakeAi } from "./testing";

const gemma = "@cf/google/gemma-4-26b-a4b-it";
const messages = [
  { role: "system" as const, content: "secret rules" },
  { role: "user" as const, content: "secret question" },
];

const bytes = (text: string) => new TextEncoder().encode(text);
const openai = (content: string | null, more = {}) =>
  `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content, ...more } }] })}\n\n`;
const finish = (reason: string) =>
  `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: reason }] })}\n\n`;
const usage = (tokensOut = 5) =>
  `data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 20, completion_tokens: tokensOut } })}\n\n`;
const done = "data: [DONE]\n\n";

function stream(chunks: (string | Uint8Array)[], end: "close" | "open" | Error = "close") {
  const cancel = vi.fn();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(typeof chunk === "string" ? bytes(chunk) : chunk);
      }
      if (end === "close") controller.close();
    },
    pull(controller) {
      if (end instanceof Error) controller.error(end);
    },
    cancel,
  });
  return { body, cancel };
}

function ask(answer: unknown, model: AnswerModel = gemma) {
  const run = vi.fn(async (_model: string, _input: object) => answer);
  const ai = workersAi({ run, toMarkdown: vi.fn() } as never);
  return { run, answer: ai.generateAnswer({ model, messages }) };
}

async function read(body: ReadableStream<Uint8Array>) {
  const answer = await ask(body).answer;
  const texts: string[] = [];
  for await (const text of answer.text) texts.push(text);
  return { text: texts.join(""), texts, usage: answer.usage };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("both shapes of a stream give the same text and the tokens", async () => {
  const one = stream([
    openai("", { role: "assistant" }),
    openai("It is "),
    openai("₹80."),
    finish("stop"),
    usage(),
    done,
  ]);
  const two = stream([
    'data: {"response":"It is "}\n\ndata: {"response":"₹80."}\n\n',
    'data: {"response":"","usage":{"prompt_tokens":20,"completion_tokens":5}}\n\n',
    done,
  ]);
  for (const { body } of [one, two]) {
    const answer = await read(body);
    expect(answer.text).toBe("It is ₹80.");
    expect(answer.usage).toEqual({ tokensIn: 20, tokensOut: 5 });
  }
});

test("one text in two shapes at once isn't doubled, and digits may come as a number", async () => {
  const both = 'data: {"response":"Hi","choices":[{"delta":{"content":"Hi"}}]}\n\n';
  expect((await read(stream([both, 'data: {"response":80}\n\n', done]).body)).text).toBe("Hi80");
});

test("cut anywhere: in a line, and in a letter of three bytes", async () => {
  const all = bytes(
    `: hello\r\n\r\n${openai("நன்றி ₹80 है।").replaceAll("\n", "\r\n")}${done.trim()}`,
  );
  for (const size of [1, 2, 3, 7, 50]) {
    const chunks = [];
    for (let at = 0; at < all.length; at += size) chunks.push(all.slice(at, at + size));
    expect((await read(stream(chunks).body)).text).toBe("நன்றி ₹80 है।");
  }
});

test("each AI is asked not to think, for a short answer that is the same every time", async () => {
  for (const model of Object.keys(answerModels) as AnswerModel[]) {
    const { run, answer } = ask(stream([done]).body, model);
    await answer;
    expect(run).toHaveBeenCalledWith(
      model,
      expect.objectContaining({ messages, stream: true, temperature: 0 }),
    );
    expect(run.mock.calls[0]?.[1]).toHaveProperty("max_tokens", expect.any(Number));
  }
  const thinking = { chat_template_kwargs: { enable_thinking: false } };
  expect(answerModels[gemma]).toMatchObject(thinking);
  expect(answerModels["@cf/zai-org/glm-4.7-flash"]).toMatchObject(thinking);
  expect(answerModels["@cf/openai/gpt-oss-20b"]).toMatchObject({ reasoning_effort: "low" });
});

test.each([
  [
    "in its own field",
    [
      openai(null, { reasoning_content: "hmm" }),
      openai(null, { reasoning: "hmm" }),
      openai("Yes."),
    ],
  ],
  [
    "between marks",
    [openai("\n<th"), openai("ink>hmm "), openai("hmm</thi"), openai("nk>\n\nYes.")],
  ],
  ["between Gemma's marks", [openai("<|channel>thought\nhmm<channel|>Yes.")]],
  ["between empty marks", [openai("<think></think>Yes.")]],
])("what the AI thinks never comes out: %s", async (_name, chunks) => {
  expect((await read(stream([...chunks, done]).body)).text.trim()).toBe("Yes.");
});

test("thinking without an answer is an empty answer, and a small '<' is text", async () => {
  expect((await read(stream([openai("<think>hmm"), done]).body)).text).toBe("");
  expect((await read(stream([openai("<"), openai("5 kg"), done]).body)).text).toBe("<5 kg");
});

test.each([
  ["breaks off", stream([openai("It is ")]), "broke off"],
  ["is too long", stream([openai("It is "), finish("length"), done]), "too long"],
  ["is too long, without saying so", stream([openai("It is "), usage(500), done]), "too long"],
  ["sends something else", stream([openai("It is "), "data: {secret\n\n"]), "broken stream"],
  ["fails", stream([openai("It is ")], new Error("9999: secret")), "Workers AI failed (9999)"],
  [
    "says that it failed",
    stream([openai("It is "), 'data: {"errors":[{"code":3040,"message":"secret"}]}\n\n']),
    "Workers AI failed (3040)",
  ],
])("an AI that %s in the middle is an error without the text", async (_name, { body }, message) => {
  const answer = await ask(body).answer;
  const texts: string[] = [];
  const error = await (async () => {
    for await (const text of answer.text) texts.push(text);
  })().catch((e) => e);
  expect(texts).toEqual(["It is "]);
  expect(error.message).toContain(message);
  expect(`${error.message}${error.cause ?? ""}`).not.toContain("secret");
});

test("the daily limit is its own error, before and in the middle", async () => {
  const run = async () => {
    throw new Error("4006: you have used up your daily free allocation of 10,000 neurons");
  };
  const ai = workersAi({ run, toMarkdown: vi.fn() } as never);
  await expect(ai.generateAnswer({ model: gemma, messages })).rejects.toBeInstanceOf(
    DailyLimitError,
  );
  const { body } = stream(['data: {"error":{"code":3036,"message":"x"}}\n\n']);
  await expect(read(body)).rejects.toBeInstanceOf(DailyLimitError);
});

test("a whole event that is an error, and an answer that was refused", async () => {
  const event = 'event: error\ndata: {"message":"secret","code":3040}\n\n';
  await expect(read(stream([openai("It is "), event, done]).body)).rejects.toThrow(
    "Workers AI failed (3040)",
  );
  const refused = stream([openai("It is "), finish("content_filter"), done]);
  await expect(read(refused.body)).rejects.toThrow("broke off");
});

test("[DONE] is the end, also when the connection stays open", async () => {
  const { body, cancel } = stream([openai("Yes."), usage(), done], "open");
  expect(await read(body)).toMatchObject({ text: "Yes.", usage: { tokensIn: 20, tokensOut: 5 } });
  expect(cancel).toHaveBeenCalled();
});

test("after the last word, the tokens get one second more", async () => {
  vi.useFakeTimers();
  const answer = read(stream([openai("Yes."), finish("stop")], "open").body);
  await vi.advanceTimersByTimeAsync(1_000);
  expect((await answer).text).toBe("Yes.");
});

test("15 seconds for the start and the first word together, and a late AI is stopped", async () => {
  vi.useFakeTimers();
  const start = async (after: number) => {
    const { body, cancel } = stream([], "open");
    const run = () => new Promise((resolve) => setTimeout(() => resolve(body), after));
    const ai = workersAi({ run, toMarkdown: vi.fn() } as never);
    const answer = (async () => {
      for await (const _ of (await ai.generateAnswer({ model: gemma, messages })).text);
    })();
    return { answer: expect(answer).rejects.toThrow("too slow"), cancel };
  };
  const slow = await start(10_000);
  await vi.advanceTimersByTimeAsync(15_000);
  await slow.answer;
  const late = await start(20_000);
  await vi.advanceTimersByTimeAsync(15_000);
  await late.answer;
  expect(late.cancel).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(5_000);
  expect(late.cancel).toHaveBeenCalled();
});

test("the AI is stopped before anybody reads, and while somebody waits", async () => {
  const early = stream([openai("One.")], "open");
  await (await ask(early.body).answer).text[Symbol.asyncIterator]().return?.();
  expect(early.cancel).toHaveBeenCalled();

  const waiting = stream([], "open");
  const answer = await ask(waiting.body).answer;
  const next = answer.text[Symbol.asyncIterator]().next();
  answer.stop();
  await expect(next).rejects.toThrow("broke off");
  expect(waiting.cancel).toHaveBeenCalled();
});

test("no stream is an error", async () => {
  await expect(ask({ response: "secret" }).answer).rejects.toThrow("didn't send a stream");
});

test("a slow AI is given up after 15 seconds without text", async () => {
  vi.useFakeTimers();
  const never = workersAi({ run: () => new Promise(() => {}), toMarkdown: vi.fn() } as never);
  const start = expect(never.generateAnswer({ model: gemma, messages })).rejects.toThrow(
    "too slow",
  );
  await vi.advanceTimersByTimeAsync(15_000);
  await start;

  const { body, cancel } = stream([openai(null, { reasoning: "hmm" })], "open");
  const silent = expect(read(body)).rejects.toThrow("too slow");
  await vi.advanceTimersByTimeAsync(15_000);
  await silent;
  expect(cancel).toHaveBeenCalled();
});

test("who stops reading stops the AI", async () => {
  const { body, cancel } = stream([openai("One. "), openai("Two. ")], "open");
  const answer = await ask(body).answer;
  for await (const _ of answer.text) break;
  expect(cancel).toHaveBeenCalled();
});

test("over the web", async () => {
  const web = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", web);
  const ai = restAi("account", "token");
  web.mockResolvedValueOnce(
    new Response(stream([openai("Yes."), done]).body, {
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
    }),
  );
  const answer = await ai.generateAnswer({ model: gemma, messages });
  const texts: string[] = [];
  for await (const text of answer.text) texts.push(text);
  expect(texts).toEqual(["Yes."]);
  expect(web.mock.calls[0]?.[0]).toMatch(/\/accounts\/account\/ai\/run\/@cf\/google\/gemma-4/);

  web.mockResolvedValueOnce(
    Response.json({ success: false, errors: [{ code: 3036, message: "x" }] }, { status: 429 }),
  );
  await expect(ai.generateAnswer({ model: gemma, messages })).rejects.toBeInstanceOf(
    DailyLimitError,
  );
});

test("the stand-in answers from the business information, or doesn't know", async () => {
  const pages =
    "<business_info>\nPage: Shipping price\nDelivery costs ₹80.\nOpen on weekdays.\n</business_info>";
  const say = async (question: string) => {
    const answer = await fakeAi().generateAnswer({
      model: gemma,
      messages: [
        { role: "system", content: "Rules: only from <business_info>" },
        {
          role: "user",
          content: `${pages}\n\n<visitor_question>\n${question}\n</visitor_question>`,
        },
      ],
    });
    const texts: string[] = [];
    for await (const text of answer.text) texts.push(text);
    expect(answer.usage?.tokensIn).toBeGreaterThan(0);
    return texts;
  };
  expect((await say("how much is delivery?")).join("")).toBe("Delivery costs ₹80.");
  expect((await say("how much is delivery?")).length).toBeGreaterThan(1);
  expect((await say("do you sell cars")).join("")).toBe("NO_ANSWER");
});

test("nothing is waited for longer than the caller says", async () => {
  vi.useFakeTimers();
  const never = () => new Promise(() => {});
  const ai = workersAi({ run: never, toMarkdown: vi.fn() } as never);
  const until = Date.now() + 4_000;
  const search = expect(ai.embed(["a"], until)).rejects.toThrow("too slow");
  const start = expect(ai.generateAnswer({ model: gemma, messages, until })).rejects.toThrow(
    "too slow",
  );
  await vi.advanceTimersByTimeAsync(4_000);
  await Promise.all([search, start]);

  // In the middle of an answer too, although words still come.
  const { body, cancel } = stream([openai("It is ")], "open");
  const run = async () => body;
  const middle = workersAi({ run, toMarkdown: vi.fn() } as never);
  const answer = await middle.generateAnswer({ model: gemma, messages, until: Date.now() + 4_000 });
  const texts = answer.text[Symbol.asyncIterator]();
  expect(await texts.next()).toEqual({ done: false, value: "It is " });
  const rest = expect(texts.next()).rejects.toThrow("too slow");
  await vi.advanceTimersByTimeAsync(4_000);
  await rest;
  expect(cancel).toHaveBeenCalled();
});

/**
 * Cloudflare's reader, with a clock of its own. `gaps`: the ms before each bit of the answer. A read ends when
 * it has enough bytes, and never waits for more. Gives the longest wait and how often we read.
 */
async function readPaced(gaps: number[]) {
  vi.useFakeTimers({ toFake: ["Date"] });
  let now = Date.now();
  const bits = gaps.map((gap, i) => {
    now += gap;
    const last = i === gaps.length - 1 ? finish("stop") + done : "";
    return { at: now, bytes: bytes(openai("day ", { padding: "x".repeat(380) }) + last) };
  });
  let longest = 0;
  let reads = 0;
  const body = new ReadableStream();
  body.getReader = (() => ({
    cancel: async () => {},
    async readAtLeast(least: number, buffer: Uint8Array) {
      const start = Date.now();
      let size = 0;
      while (size < least && bits.length > 0) {
        const bit = bits.shift();
        if (!bit) break;
        buffer.set(bit.bytes, size);
        size += bit.bytes.length;
        vi.setSystemTime(Math.max(Date.now(), bit.at));
      }
      longest = Math.max(longest, Date.now() - start);
      reads++;
      return { done: size === 0, value: buffer.subarray(0, size) };
    },
  })) as never;
  const run = async () => body;
  const ai = workersAi({ run, toMarkdown: vi.fn() } as never);
  const answer = await ai.generateAnswer({ model: gemma, messages, inBatches: true });
  for await (const _ of answer.text) {
    // only the waiting counts here
  }
  return { longest, reads };
}
const even = (count: number, gap: number) => new Array<number>(count).fill(gap);

test("two bits that come together don't make a slow AI look quick", async () => {
  const { longest } = await readPaced([...even(20, 330), 0, ...even(60, 330)]);
  expect(longest).toBeLessThan(2_000); // after 15 seconds without a word we would give up
});

test("an AI that gets slow halfway is still read in time", async () => {
  const { longest } = await readPaced([...even(100, 5), ...even(60, 330)]);
  expect(longest).toBeLessThan(7_000);
});

test("a quick AI doesn't wake us for every bit", async () => {
  expect((await readPaced(even(100, 20))).reads).toBeLessThan(13);
  expect((await readPaced(even(100, 5))).reads).toBeLessThan(13);
});
