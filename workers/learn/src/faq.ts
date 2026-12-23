import { DailyLimitError, embedModel } from "@plugreply/ai/index";
import { countTokens, textToEmbed } from "@plugreply/shared/chunks";
import type { SourceReason } from "@plugreply/shared/schemas/learning";
import type { Deps } from "./deps";

/** Learns one answer the owner typed, as one piece. Safe to run twice. */
export async function faq(sourceId: string, deps: Deps): Promise<string> {
  const { store, ai } = deps;
  const typed = await store.getFaq({ sourceId });
  if (!typed || typed.isLearned) return "ignored"; // removed, or this message came twice
  const { question, answer } = typed;
  const tokenCount = countTokens(answer);
  try {
    const [embedding] = await ai.embed([
      textToEmbed({ heading: question, content: answer, tokenCount }),
    ]);
    if (!embedding) throw new Error("An embedding is missing");
    const text = { sourceId, question, answer, embeddingModel: embedModel, tokenCount };
    return (await store.learnFaq({ ...text, embedding })) ? "learned" : "ignored";
  } catch (error) {
    if (error instanceof DailyLimitError) return failFaq(sourceId, "daily_limit", deps);
    throw error;
  }
}

/** The owner sees why, and can try again. An older text of this answer stays in use. */
export async function failFaq(
  sourceId: string,
  reason: SourceReason,
  { store }: Deps,
): Promise<string> {
  const now = await store.getFaq({ sourceId });
  if (!now || now.isLearned) return "ignored"; // a newer message was faster
  await store.setSourceStatus({ sourceId, status: "failed", reason });
  return reason;
}
