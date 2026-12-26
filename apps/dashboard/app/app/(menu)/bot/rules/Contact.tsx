import { indianMobile } from "@plugreply/shared/phone";
import type { BotRules } from "@plugreply/shared/schemas/bot-settings";
import { Button } from "@plugreply/ui/button";
import { TextInput } from "@plugreply/ui/text-input";
import { useRef } from "react";
import type { ZodError } from "zod";
import { useOwner } from "../../../../../components/Owner";
import { shownRules } from "./saved";

export const shownContact = shownRules.pick({ whatsappNumber: true, contactEmail: true });
/** What visitors see, as it is saved. */
export type Contact = ReturnType<typeof shownContact.parse>;
/** The two boxes as they are filled in. */
export type TypedContact = Record<keyof Contact, string>;

export const fillContact = ({ whatsappNumber, contactEmail }: BotRules): TypedContact => ({
  whatsappNumber: whatsappNumber?.replace("+91", "") ?? "",
  contactEmail: contactEmail ?? "",
});

/** What would be saved. What isn't a number stays as it was typed, and is refused. */
export const toContact = ({ whatsappNumber, contactEmail }: TypedContact) => ({
  whatsappNumber: indianMobile(whatsappNumber) ?? (whatsappNumber.trim() || null),
  contactEmail: contactEmail.trim() || null,
});

/** What is wrong with a box. These two need other words here than the shared ones. */
export function wordsFor(issue: ZodError["issues"][number]): string {
  if (issue.path[0] === "whatsappNumber") return "Enter a 10-digit mobile number.";
  if (issue.path[0] === "contactEmail" && issue.code === "too_big") {
    return `Use ${issue.maximum} letters or fewer.`;
  }
  return issue.message;
}

type Props = {
  typed: TypedContact;
  change: (field: keyof Contact, value: string) => void;
  errors: Partial<Record<string, string>>;
};

/**
 * The number and the email that visitors see: in setup and in "How your bot answers". Neither is ever filled in without
 * the owner: the sign-in email only with a tap.
 */
export function ContactBoxes({ typed, change, errors }: Props) {
  const { email } = useOwner();
  const emailBox = useRef<HTMLInputElement>(null);
  return (
    <>
      <TextInput
        label="WhatsApp number"
        name="whatsappNumber"
        type="tel"
        autoComplete="off"
        placeholder="98765 43210"
        value={typed.whatsappNumber}
        onChange={(event) => change("whatsappNumber", event.target.value)}
        hint="Your 10-digit mobile number. Visitors will see it and can message you."
        error={errors.whatsappNumber}
      />
      <div className="flex flex-col items-start gap-3">
        <div className="w-full">
          <TextInput
            ref={emailBox}
            label="Business email"
            name="contactEmail"
            type="email"
            autoComplete="off"
            value={typed.contactEmail}
            onChange={(event) => change("contactEmail", event.target.value)}
            hint="Visitors will see this email and can write to you."
            error={errors.contactEmail}
          />
        </div>
        {email && !typed.contactEmail && (
          <Button
            variant="secondary"
            className="max-w-full"
            onClick={() => {
              change("contactEmail", email);
              emailBox.current?.focus();
            }}
          >
            <span className="truncate">Use {email}</span>
          </Button>
        )}
      </div>
    </>
  );
}
