const words = "Hi! I use PlugReply, and this is what I think: ";

/** Opens the owner's own WhatsApp, with a chat to us. Undefined without a number, or with one that isn't only digits. */
export const feedbackLink = (number: string) =>
  /^\d{8,15}$/.test(number)
    ? `https://wa.me/${number}?text=${encodeURIComponent(words)}`
    : undefined;
