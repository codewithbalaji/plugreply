import { z } from "zod";
import { limits } from "../limits";

/** POST /api/bots/:botId/faqs. With `sourceId` it changes that answer. */
export const faqRequest = z.strictObject({
  sourceId: z.uuid().optional(),
  question: z
    .string()
    .trim()
    .min(1, "Type a question.")
    .max(limits.question, `Use ${limits.question} letters or fewer.`),
  answer: z
    .string()
    .trim()
    .min(1, "Type an answer.")
    .max(limits.answer, `Use ${limits.answer.toLocaleString("en-IN")} letters or fewer.`),
});

export type FaqResponse = { sourceId: string };
