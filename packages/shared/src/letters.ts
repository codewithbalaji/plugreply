/**
 * A letter with all its signs: É, கோ, and letters that are written as one, like श्री, क्ष and ஸ்ரீ. Not
 * Intl.Segmenter: older phones don't have it, and those that do disagree about श्री.
 */
const letter =
  /(?:\p{L}\p{M}*[\u094D\u09CD\u0A4D\u0ACD\u0B4D\u0C4D\u0CCD\u0D4D]\u200D?(?=\p{L})|க்(?=ஷ)|[ஸஶ]்(?=ரீ))*[\p{L}\p{N}]\p{M}*/u;
/** A flag, or one picture with its colour and whatever is joined to it. */
const emoji =
  /\p{Regional_Indicator}{2}|\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]*(?:\u200D\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]*)*/u;

/**
 * For the round mark: PS for Priya's Sarees, P for priyasarees.in, க for கடை. "" when the name has none.
 * Two stand together only when both are bare: letters with signs are wide, and two of them read like a word.
 */
export function firstLetters(name: string): string {
  const [one = "", two = ""] = name
    .normalize("NFC")
    .split(/\s+/)
    .map((word) => letter.exec(word)?.[0].toUpperCase())
    .filter(Boolean);
  if (!one) return emoji.exec(name)?.[0] ?? "";
  return Array.from(one + two).length === 2 ? one + two : one;
}
