import { env } from "../env";

/** A setting of the build, because these pages are made then. Supabase is what really refuses a new account. */
export const byInvitation = env.NEXT_PUBLIC_BY_INVITATION === "yes";

const contact = "hello@plugreply.bkads.in";

export function AskForInvitation() {
  return (
    <p className="text-ink-muted">
      Would you like an invitation? Write to{" "}
      <a
        href={`mailto:${contact}`}
        className="inline-flex min-h-12 items-center rounded-md font-semibold text-action-text underline outline-none focus-visible:shadow-focus"
      >
        {contact}
      </a>
    </p>
  );
}
