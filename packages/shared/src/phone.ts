/**
 * An Indian mobile number as we save it: +91 and the 10 digits. Null when it isn't one.
 *
 * People write it in many ways: +91 98765 43210, 098765-43210, wa.me/919876543210, ९८७६५ ४३२१०. Only spaces and
 * marks are dropped. Any other letter or digit stays, so a number with something else in it is refused.
 */
export function indianMobile(typed: string): string | null {
  const digits = typed
    .normalize("NFKC") // full-width digits
    .trim()
    // In every Indian script the digits 0 to 9 end in 6 to F.
    .replace(/(?=[\u0900-\u0d7f])\p{Nd}/gu, (digit) => String((digit.charCodeAt(0) & 15) - 6))
    .replace(/^(?:https?:\/\/)?wa\.me\/(\+?\d+)\/?(?:\?.*)?$/i, "$1")
    .replace(/[^\p{L}\p{N}+]/gu, "")
    .replace(/^(?:\+?0{0,2}91)?0?(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

/** A saved number the way people read it: 98765 43210. */
export const readablePhone = (saved: string): string =>
  saved.replace(/^\+91(\d{5})(\d{5})$/, "$1 $2");
