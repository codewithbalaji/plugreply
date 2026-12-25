const words = "Hi! I use PlugReply, and this is what I think: ";

/**
 * Opens the owner's own WhatsApp, with a chat to us. Undefined without a number, or with one that isn't only
 * digits. No country code starts with 0: WhatsApp would say that the number doesn't exist.
 */
export const feedbackLink = (number: string) =>
  /^[1-9]\d{7,14}$/.test(number)
    ? `https://wa.me/${number}?text=${encodeURIComponent(words)}`
    : undefined;
