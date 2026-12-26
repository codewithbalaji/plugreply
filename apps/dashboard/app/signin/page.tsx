import { buttonClass } from "@bellreply/ui/button";
import type { Metadata } from "next";
import Link from "next/link";
import { AskForInvitation, byInvitation } from "../../components/ByInvitation";
import { LegalLinks } from "../../components/LegalLinks";
import { SignInCard } from "../../components/SignInCard";
import { SignInForm } from "./SignInForm";

export const metadata: Metadata = { title: "Sign in · BellReply" };

export default function SignIn() {
  return (
    <SignInCard title="Sign in" hasSwitch>
      {byInvitation && (
        <p className="text-ink-muted">
          BellReply is by invitation for now. Use the email that we invited.
        </p>
      )}
      <SignInForm />
      {byInvitation ? (
        <AskForInvitation />
      ) : (
        <Link href="/signup" className={buttonClass({ variant: "ghost" })}>
          New here? Make an account
        </Link>
      )}
      <LegalLinks />
    </SignInCard>
  );
}
