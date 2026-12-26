import { buttonClass } from "@bellreply/ui/button";
import type { Metadata } from "next";
import Link from "next/link";
import { AskForInvitation, byInvitation } from "../../components/ByInvitation";
import { LegalLinks } from "../../components/LegalLinks";
import { SignInCard } from "../../components/SignInCard";
import { SignUpForm } from "./SignUpForm";

export const metadata: Metadata = { title: "Make your account · BellReply" };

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
