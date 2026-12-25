import { env } from "../env";

const email = env.NEXT_PUBLIC_CONTACT_EMAIL;

/** Where people write to us: for an invitation, about their data, about our page reader. Somebody must read it. */
export const ContactLink = () => (
  <a
    href={`mailto:${email}`}
    className="inline-flex min-h-12 items-center break-all rounded-md font-semibold text-action-text underline outline-none focus-visible:shadow-focus"
  >
    {email}
  </a>
);
