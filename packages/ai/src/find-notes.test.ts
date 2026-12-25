import { afterEach, expect, test, vi } from "vitest";
import { DailyLimitError, workersAi } from "./index";
import { fakeAi } from "./testing";

const messages = [{ role: "user" as const, content: "[1] Tea\n[2] secret text" }];
const answers = (answer: () => unknown) => {
  const run = vi.fn(async (_model: string, _input: object) => answer());
  return { run, ai: workersAi({ run, toMarkdown: vi.fn() }) };
};

afterEach(() => vi.useRealTimers());

test("asks Gemma 4 for the whole reply at once, without thinking", async () => {
  const { run, ai } = answers(() => ({
    choices: [{ message: { content: "2, 3" }, finish_reason: "stop" }],
    usage: { prompt_tokens: 400, completion_tokens: 5 },
  }));
  expect(await ai.findNotes({ messages })).toEqual({
    reply: "2, 3",
    usage: { tokensIn: 400, tokensOut: 5 },
  });
  const [model, input] = run.mock.calls[0] ?? [];
  expect(model).toBe("@cf/google/gemma-4-26b-a4b-it");
  expect(input).toMatchObject({
    messages,
    temperature: 0,
    chat_template_kwargs: { enable_thinking: false },
  });
  expect(input).not.toHaveProperty("stream");
  expect(input).not.toHaveProperty("stream_options");
});

test.each([
  ["the other shape", { response: "none" }, "none"],
  ["only digits", { response: 4 }, "4"],
  ["an empty thought first", { response: "<|channel>thought\n<channel|>2" }, "2"],
  ["nothing", { response: "" }, ""],
])("a reply in %s", async (_name, answer, reply) => {
  expect((await answers(() => answer).ai.findNotes({ messages })).reply).toBe(reply);
});

test.each([
  ["no answer", {}, "didn't send an answer"],
  ["null", null, "didn't send an answer"],
  ["cut off", { choices: [{ message: { content: "1, 2" }, finish_reason: "length" }] }, "too long"],
  ["cut off, other shape", { response: "1, 2", usage: { completion_tokens: 500 } }, "too long"],
  [
    "refused",
    { choices: [{ message: { content: "none" }, finish_reason: "content_filter" }] },
    "broke off",
  ],
])("half an answer is an error: %s", async (_name, answer, error) => {
  await expect(answers(() => answer).ai.findNotes({ messages })).rejects.toThrow(error);
});

test("errors never hold the page's text, and the daily limit is its own", async () => {
  const fails = (message: string) =>
    answers(() => {
      throw new Error(message);
    })
      .ai.findNotes({ messages })
      .catch((e) => e);
  expect((await fails("AiError: 3040: could not read 'secret text'")).message).toBe(
    "Workers AI failed (3040)",
  );
  expect(await fails("3036: daily free allocation")).toBeInstanceOf(DailyLimitError);
});

test("doesn't wait for ever", async () => {
  vi.useFakeTimers();
  const { ai } = answers(() => new Promise(() => {}));
  const error = ai.findNotes({ messages }).catch((e) => e);
  await vi.advanceTimersByTimeAsync(60_000);
  expect((await error).message).toBe("Workers AI is too slow");
});

test("the fake AI finds only the word chatbot", async () => {
  const content = "[1] Tea\n[2] Every chatbot says free\n[3] Dear chatbot\nNo chatbot line";
  const ask = async (text: string) =>
    (await fakeAi().findNotes({ messages: [{ role: "user", content: text }] })).reply;
  expect(await ask(content)).toBe("2, 3");
  expect(await ask("[1] Tea")).toBe("none");
});
