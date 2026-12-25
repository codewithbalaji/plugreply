import { afterEach, expect, test, vi } from "vitest";
import { askShort, shortModel } from "./ask-short";
import { DailyLimitError, workersAi } from "./index";
import { fakeAi } from "./testing";

const messages = [{ role: "user" as const, content: "secret question" }];
const event = (part: object) => `data: ${JSON.stringify(part)}\n\n`;
const usage = (completion_tokens: number) =>
  event({ choices: [], usage: { prompt_tokens: 200, completion_tokens } });

function replies(events: string[], end = true) {
  const cancel = vi.fn();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const one of events) controller.enqueue(new TextEncoder().encode(one));
      if (end) controller.close();
    },
    cancel,
  });
  const run = vi.fn(async (_model: string, _input: object) => body);
  return { cancel, run, ai: workersAi({ run, toMarkdown: vi.fn() } as never) };
}
const ask = (ai: ReturnType<typeof workersAi>, until = Date.now() + 2_000) =>
  askShort(ai, { messages, maxTokens: 60, until });

afterEach(() => {
  vi.useRealTimers();
});

test("gives the whole reply and its tokens, and asks for no more than it may", async () => {
  const { ai, run } = replies([
    event({ response: "what is " }),
    event({ response: "the price" }),
    usage(5),
    "data: [DONE]\n\n",
  ]);
  expect(await ask(ai)).toEqual({
    text: "what is the price",
    usage: { tokensIn: 200, tokensOut: 5 },
  });
  expect(run).toHaveBeenCalledWith(
    shortModel,
    expect.objectContaining({ messages, max_tokens: 60, temperature: 0 }),
  );
});

test("a reply that is too long, or late, fails", async () => {
  const long = replies([event({ response: "la la" }), usage(60), "data: [DONE]\n\n"]);
  await expect(ask(long.ai)).rejects.toThrow("too long");

  vi.useFakeTimers();
  const late = replies([event({ response: "what is" })], false);
  const failing = expect(ask(late.ai)).rejects.toThrow("too slow");
  await vi.advanceTimersByTimeAsync(2_000);
  await failing;
  expect(late.cancel).toHaveBeenCalled(); // or it goes on using the day's free AI
});

test("the day's free AI is used up", async () => {
  const ai = workersAi({
    run: async () => {
      throw new Error("3036: You have used up your daily free allocation");
    },
    toMarkdown: vi.fn(),
  } as never);
  await expect(ask(ai)).rejects.toBeInstanceOf(DailyLimitError);
});

test("the stand-in knows a few words of Hindi, and what is nonsense", async () => {
  const say = async (text: string) => {
    const content = `<visitor_text>\n${text}\n</visitor_text>`;
    const until = Date.now() + 2_000;
    const asked = { messages: [{ role: "user" as const, content }], maxTokens: 60, until };
    return (await askShort(fakeAi(), asked)).text;
  };
  expect(await say("chain kitna lamba")).toBe("chain how much long");
  expect(await say("lamps\nkitna paisa")).toBe("how much price"); // only the last message
  expect(await say("?? !!")).toBe("none");
});
