import { buttonClass } from "@bellreply/ui/button";
import Link from "next/link";
import { byInvitation } from "./ByInvitation";

/** The width and the big headings of the pages for people who don't have an account yet. */
export const wide = "mx-auto w-full max-w-360 px-4 sm:px-8 lg:px-16";
export const section = "font-heading text-section text-balance break-words";

/** While sign-up is closed, the same page says how to ask for an invitation. */
export const AccountButton = ({ size = "lg" }: { size?: "md" | "lg" }) => (
  <Link
    href="/signup"
    prefetch={false}
    className={`${buttonClass({ size })} whitespace-nowrap motion-safe:transition-transform motion-safe:duration-[120ms] motion-safe:active:scale-[0.98] max-sm:w-full`}
  >
    {byInvitation ? "Ask for an invitation" : "Get a free account"}
  </Link>
);

/** What happens after the button, so that the wait is no surprise. The email is `let_in` in workers/learn. */
export const afterButton = byInvitation
  ? "By invitation for now. The Free plan costs nothing."
  : "We email you when you can start. It can take some days.";
