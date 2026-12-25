import { env } from "../env";
import { ContactLink } from "./ContactLink";

/** A setting of the build, because these pages are made then. Supabase is what really refuses a new account. */
export const byInvitation = env.NEXT_PUBLIC_BY_INVITATION === "yes";

export function AskForInvitation() {
  return (
    <p className="text-ink-muted">
      Would you like an invitation? Write to <ContactLink />
    </p>
  );
}
