import type { Metadata } from "next";
import { SignInCard } from "../../components/SignInCard";
import { SignInForm } from "./SignInForm";

export const metadata: Metadata = { title: "Sign in · PlugReply" };

export default function SignIn() {
  return (
    <SignInCard title="Sign in or start free">
      <p className="text-ink-muted">New here? Just sign in. It's free.</p>
      <SignInForm />
    </SignInCard>
  );
}
