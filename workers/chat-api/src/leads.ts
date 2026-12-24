import type { Db } from "@plugreply/db/client";
import { DbError, saveLead } from "@plugreply/db/functions";
import { AppError } from "@plugreply/shared/errors";
import type { BotRules } from "@plugreply/shared/schemas/bot-settings";
import type { LeadForm } from "@plugreply/shared/schemas/chat";
import { consentText, type LeadResponse, type leadRequest } from "@plugreply/shared/schemas/leads";
import type { Pass } from "./session-pass";

/** What the visitor reads when the database is down. The log has the reason. */
export const notSaved = "We couldn't send your details. Please try again.";

/** The form for this chat, or undefined for none. `leadRequired` isn't used: a visitor can always skip. */
export function leadForm(
  storeName: string,
  { leadMode }: BotRules,
  isPreview: boolean,
): LeadForm | undefined {
  if (isPreview || leadMode === "off") return;
  // Owners save the name straight from the browser. A line end in it would make leadRequest refuse the sentence.
  return { when: leadMode, consentText: consentText(storeName.replace(/[\s\p{Cc}]+/gu, " ")) };
}

/**
 * Saves the form. Which chat it is, and what the visitor agreed to, come only from the pass. So the sentence is
 * the one we showed, also when the owner changed the name or turned the form off since.
 * It isn't a message, and nothing of it goes to the AI.
 */
export async function saveEnquiry(
  db: Db,
  { accountId, botId, conversationId, isPreview, consentText }: Pass,
  { name, phone, email, consentText: sent }: ReturnType<typeof leadRequest.parse>,
): Promise<LeadResponse> {
  const words = "Please open the chat again.";
  // This window was given no form. The database refuses a try-out too.
  if (isPreview || !consentText) throw new AppError("SESSION_EXPIRED", words);
  if (sent !== consentText) throw new AppError("VALIDATION_FAILED", words, { consentText: words });
  const lead = { accountId, botId, conversationId, name, phone, email, consentText };
  await saveLead(db, lead).catch((error) => {
    if (error instanceof DbError && error.code === "TOO_SOON") {
      throw new AppError(
        "TOO_SOON",
        "We can't take your details right now. Please try again later.",
      );
    }
    throw error;
  });
  return { saved: true };
}
