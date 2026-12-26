import { type BotRules, defaultRules } from "@plugreply/shared/schemas/bot-settings";
import type { ContactLinks, FallbackReason } from "@plugreply/shared/schemas/chat";

/** What the buttons open. Null when the owner didn't fill it in. We never show the sign-in email instead. */
export function contactLinks({ whatsappNumber, contactEmail }: BotRules): ContactLinks {
  return {
    whatsapp: whatsappNumber && `https://wa.me/${whatsappNumber.slice(1)}`, // without the +
    email: contactEmail && `mailto:${contactEmail}`,
  };
}

/**
 * What the visitor reads in place of an answer. Words that the owner wrote stay, whatever the reason. The ready-made
 * ones say what happened: "I'm not sure" only when the bot didn't know. And "ask us directly" only above a button.
 */
export function fallbackText(rules: BotRules, reason: FallbackReason): string {
  const { whatsappNumber, contactEmail, unknownReply } = rules;
  if (unknownReply !== defaultRules.unknownReply) return unknownReply;
  const canAsk = whatsappNumber || contactEmail;
  if (reason === "not_found") {
    return canAsk ? unknownReply : "I'm not sure about that. Please try asking in other words.";
  }
  return `I can't answer right now. ${canAsk ? "You can ask us directly." : "Please try again later."}`;
}

/** Under an answer that broke off. The window shows the same words (packages/shared/src/i18n/en.json). */
export const checkWithUs = "Please check this with us.";
