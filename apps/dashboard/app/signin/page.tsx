import type { Metadata } from "next";
import { AskForInvitation, byInvitation } from "../../components/ByInvitation";
import { LegalLinks } from "../../components/LegalLinks";
import { SignInCard } from "../../components/SignInCard";
import { SignInForm } from "./SignInForm";

export const metadata: Metadata = { title: "Sign in · PlugReply" };

export default function SignIn() {
  return (
    <SignInCard title={byInvitation ? "Sign in" : "Sign in or start free"}>
      <p className="text-ink-muted">
        {byInvitation
          ? "PlugReply is by invitation for now. Use the email that we invited."
          : "New here? Just sign in. It's free."}
      </p>
      <SignInForm />
      {byInvitation && <AskForInvitation />}
      <LegalLinks />
    </SignInCard>
  );
}
