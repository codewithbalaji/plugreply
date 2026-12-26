/**
 * The Terms that owners accept today. We save it with their yes. When the words in apps/dashboard/app/terms/page.tsx
 * change, give it a new date and add the line that yes-words.test.ts asks for.
 */
export const termsVersion = "2026-12-27";

/**
 * What an owner says yes to, word for word: the boxes show it, and the server saves it with the yes. The browser only
 * sends which box it was. "the Terms" is a link on the screen, but the words around it stay the same.
 */
export const yesWords = {
  terms: "I'm 18 or older and I accept the Terms.",
  email: "BellReply may email me tips and offers.",
  whatsapp: "BellReply may send me tips and offers on WhatsApp.",
};
