import { buttonClass } from "@bellreply/ui/button";
import Link from "next/link";
import { AskForInvitation, byInvitation } from "../../components/ByInvitation";
import { LegalLinks } from "../../components/LegalLinks";
import { SignInCard } from "../../components/SignInCard";
import { pageMetadata } from "../../lib/site-pages";
import { SignUpForm } from "./SignUpForm";

/** Not in sitePages, so Google may not show it. A shared link still says what it is. */
export const metadata = {
  ...pageMetadata(
    "/signup",
    byInvitation ? "By invitation for now · BellReply" : "Make your account · BellReply",
    byInvitation
      ? "BellReply answers visitors on your website and brings you enquiries. See how to ask for an invitation."
      : "Make your free BellReply account. Your bot answers visitors on your website and brings you enquiries. We email you when you can start.",
  ),
  robots: { index: false },
};

/** While sign-up is closed this page has no form. Should the setting say "open" too early, Supabase still refuses. */
export default function SignUp() {
  return (
    <SignInCard title={byInvitation ? "By invitation for now" : "Make your account"} hasSwitch>
      {byInvitation ? (
        <>
          <p>You can't make an account by yourself yet. We invite each business.</p>
          <AskForInvitation />
        </>
      ) : (
        <>
          <p className="text-ink-muted">Free. We let businesses in one after the other.</p>
          <SignUpForm />
        </>
      )}
      <Link href="/signin" className={buttonClass({ variant: "ghost" })}>
        Have an account? Sign in
      </Link>
      <LegalLinks />
    </SignInCard>
  );
}
