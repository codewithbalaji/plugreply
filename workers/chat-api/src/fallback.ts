import { type BotRules, defaultRules } from "@plugreply/shared/schemas/bot-settings";
import type { ContactLinks, FallbackReason } from "@plugreply/shared/schemas/chat";

/** What the buttons open. Null when the owner didn't fill it in. We never show the sign-in email instead. */
export function contactLinks({ whatsappNumber, contactEmail }: BotRules): ContactLinks {
  return {
    whatsapp: whatsappNumber && `https://wa.me/${whatsappNumber.slice(1)}`, // without the +
    email: contactEmail && `mailto:${contactEmail}`,
  };
}

/** The owner's words. The ready-made ones say "ask us directly", and without a button nobody can. */
export function fallbackText(rules: BotRules, reason: FallbackReason): string {
  const { whatsappNumber, contactEmail, unknownReply } = rules;
  if (whatsappNumber || contactEmail || unknownReply !== defaultRules.unknownReply) {
    return unknownReply;
  }
  return reason === "not_found"
    ? "I'm not sure about that. Please try asking in other words."
    : "I can't answer right now. Please try again later.";
}

/** Under an answer that broke off. The window shows the same words (packages/shared/src/i18n/en.json). */
export const checkWithUs = "Please check this with us.";
