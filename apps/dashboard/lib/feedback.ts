const thoughts = "Hi! I use PlugReply, and this is what I think: ";
export const helpWords = "Hi! I need help with PlugReply: ";

/**
 * Opens the person's own WhatsApp, with a chat to us that begins with these words. Undefined without a number, or with one that isn't only
 * digits. No country code starts with 0: WhatsApp would say that the number doesn't exist.
 */
export const feedbackLink = (number: string, words = thoughts) =>
  /^[1-9]\d{7,14}$/.test(number)
    ? `https://wa.me/${number}?text=${encodeURIComponent(words)}`
    : undefined;
