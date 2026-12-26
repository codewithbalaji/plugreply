/** A number as we save it: + and 8 to 15 digits. One from India is a mobile number. The database checks the same. */
export const savedPhone = /^\+(?:91[6-9]\d{9}|(?!91)[1-9]\d{7,14})$/;

/**
 * A phone number as we save it, or null when it isn't one. One from another country needs its country code, with + or
 * 00 in front. 10 digits without one are an Indian mobile number, and get +91.
 *
 * People write it in many ways: +91 98765 43210, 098765-43210, wa.me/919876543210, ९८७६५ ४३२१०. Only spaces and
 * marks are dropped. Any other letter or digit stays, so a number with something else in it is refused.
 */
export function phoneNumber(typed: string): string | null {
  const digits = typed
    .normalize("NFKC") // full-width digits
    .trim()
    // In every Indian script the digits 0 to 9 end in 6 to F.
    .replace(/(?=[\u0900-\u0d7f])\p{Nd}/gu, (digit) => String((digit.charCodeAt(0) & 15) - 6))
    // Such a link has the country code, without the +. Some Indians leave it out. But 65 is Singapore.
    .replace(/^(?:https?:\/\/)?wa\.me\/\+?(\d+)\/?(?:\?.*)?$/i, (_, number: string) =>
      /^(?!65)[6-9]\d{9}$/.test(number) ? number : `+${number}`,
    )
    .replace("(0)", "") // +44 (0)20 7946 0958: only for calls inside the country
    .replace(/[^\p{L}\p{N}+]/gu, "");
  const indian = digits.replace(/^(?:\+?0{0,2}91)?0?(?=\d{10}$)/, "");
  const number = /^[6-9]\d{9}$/.test(indian) ? `+91${indian}` : digits.replace(/^00/, "+");
  return savedPhone.test(number) ? number : null;
}

/** A saved number the way people read it: 98765 43210. One from another country keeps its code: +14155550100. */
export const readablePhone = (saved: string): string =>
  saved.replace(/^\+91(\d{5})(\d{5})$/, "$1 $2");
