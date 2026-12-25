import type { AiAnswer, AnswerAi, AnswerRequest } from "./index";

export const shortModel = "@cf/google/gemma-4-26b-a4b-it";

/**
 * One short question to the AI, and its whole reply. Fails when the reply is longer than `maxTokens`, or not there
 * at `until`, in ms like Date.now().
 */
export async function askShort(
  ai: AnswerAi,
  request: Required<Pick<AnswerRequest, "messages" | "maxTokens" | "until">> &
    Pick<AnswerRequest, "inBatches">,
): Promise<{ text: string; usage: AiAnswer["usage"] }> {
  const answer = await ai.generateAnswer({ ...request, model: shortModel });
  let text = "";
  for await (const more of answer.text) text += more;
  return { text, usage: answer.usage };
}
