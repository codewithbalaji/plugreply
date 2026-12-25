import type { AiAnswer, AnswerRequest } from "./index";

/** The AI that looks for notes to a chatbot in a page's text. The one that writes the answers too. */
export const notesModel = "@cf/google/gemma-4-26b-a4b-it";

export type NotesRequest = {
  /** From `noteQuestion` in packages/shared/src/page-check.ts, which reads the reply too. */
  messages: AnswerRequest["messages"];
  /** In ms, like Date.now(). A minute when it isn't given. */
  until?: number;
};
export type NotesReply = { reply: string; usage?: AiAnswer["usage"] };
export type NotesAi = {
  /** The whole reply at once, because waking up for every bit costs computing time. */
  findNotes(request: NotesRequest): Promise<NotesReply>;
};

export const notesInput = (messages: NotesRequest["messages"]) => ({
  messages,
  temperature: 0,
  max_tokens: 500, // about 120 sentences
  // As in answerModels, but "stream_options" is refused without a stream.
  chat_template_kwargs: { enable_thinking: false },
});

/** The models don't agree on the shape. */
type Whole = {
  response?: string | number | null; // a number when the text is only digits
  choices?: { message?: { content?: string | null }; finish_reason?: string | null }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
};

export function readWhole(answer: unknown): NotesReply {
  const whole = (typeof answer === "object" ? answer : null) as Whole | null;
  const choice = whole?.choices?.[0];
  const reply = choice?.message?.content ?? whole?.response;
  if (typeof reply !== "string" && typeof reply !== "number") {
    throw new Error("Workers AI didn't send an answer");
  }
  // Half a list of numbers would leave the rest of a note in the page.
  const tokensOut = whole?.usage?.completion_tokens ?? 0;
  if (choice?.finish_reason === "length" || tokensOut >= notesInput([]).max_tokens) {
    throw new Error("Workers AI's answer was too long");
  }
  if (choice?.finish_reason === "content_filter") throw new Error("Workers AI broke off");
  return {
    reply: `${reply}`,
    ...(whole?.usage && { usage: { tokensIn: whole.usage.prompt_tokens ?? 0, tokensOut } }),
  };
}
