import * as z from "zod"; // this way the build leaves out zod's translations, half of the chat worker
import { limits } from "../limits";
import { phoneNumber } from "../phone";

/** One line, without what the database refuses and what nobody sees. The two joiners belong inside Hindi words. */
const clean = (text: string) =>
  text
    .replace(/[^\P{Cf}\u200c\u200d]/gu, "")
    .replace(/[\p{Cc}\p{Cs}\p{Z}]+/gu, " ")
    .trim();
/** False for a text of joiners, fillers (like Hangul's) and blanks alone. It would be an empty line in the owner's list. */
const canBeSeen = (text: string) => /[^\p{Default_Ignorable_Code_Point}\p{Z}\u2800]/u.test(text);
/** A box of the form. Empty is the same as left out: null. */
const box = z
  .string()
  .max(1000) // nobody types this much, so cleaning it is never slow
  .transform(clean)
  .transform((text) => (canBeSeen(text) ? text : null))
  .nullish()
  .transform((typed) => typed ?? null);

/** The sentence right above "Send my details". The chat worker makes it, and the window shows it as it is. */
export const consentText = (storeName: string) =>
  `By sharing, you agree that ${storeName} may contact you about your question.`;

/**
 * POST /api/v1/leads: the form in the chat, with the chat's pass. Bot and chat come from the pass, never from here.
 * What comes out is what saveLead takes. A wrong one names its box: `phone` or `email`.
 */
export const leadRequest = z
  .strictObject({
    name: box.pipe(
      z.string().max(limits.leadName, `Use ${limits.leadName} letters or fewer.`).nullable(),
    ),
    phone: box.transform((typed, context) => {
      const phone = typed && phoneNumber(typed);
      if (typed && !phone) {
        context.addIssue({
          code: "custom",
          message: "Enter all digits. Outside India, start with + and your country code.",
        });
        return z.NEVER;
      }
      return phone;
    }),
    email: box.pipe(z.email("Enter an email like name@gmail.com").max(limits.email).nullable()),
    /** The sentence as the visitor saw it, from SessionResponse.leadForm. Only the business's name in it can differ. */
    consentText: z
      .string()
      .max(limits.consentText)
      .regex(/^By sharing, you agree that .+ may contact you about your question\.$/),
    /** The visitor pressed the button under it. */
    consent: z.literal(true),
  })
  .refine((lead) => lead.phone || lead.email, {
    path: ["phone"],
    message: "Fill in your phone number or your email.",
  });
export type LeadRequest = z.input<typeof leadRequest>;

/** Sent again, the same chat's enquiry is corrected. */
export type LeadResponse = { saved: true };
