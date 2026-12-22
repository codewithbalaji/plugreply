"use client";

import { Button } from "@plugreply/ui/button";
import { TextInput } from "@plugreply/ui/text-input";
import { Mail } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { z } from "zod";
import { HumanCheck } from "../../components/HumanCheck";
import { rememberEmail, sendLink } from "../../lib/sign-in";
import { supabase } from "../../lib/supabase";

export function SignInForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [token, setToken] = useState<string>();
  const [check, setCheck] = useState(0); // a new number asks for a new token
  const [emailError, setEmailError] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<"google" | "email">();

  async function google() {
    setError(undefined);
    setBusy("google");
    const { error } = await supabase().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback` },
    });
    if (!error) return; // the browser is on its way to Google
    setBusy(undefined);
    setError("We couldn't open Google. Try again, or use your email.");
  }

  async function sendEmail(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    const address = z.email().safeParse(email.trim());
    setEmailError(address.success ? undefined : "Enter an email like name@business.in");
    if (!address.success) return;
    if (!token) {
      setError(
        "We're still checking that you're a person. If you see a box to tick, tick it. Then try again.",
      );
      return;
    }
    setBusy("email");
    const problem = await sendLink(address.data, token);
    if (!problem) {
      rememberEmail(address.data);
      router.push("/signin/check-email");
      return;
    }
    setBusy(undefined);
    setToken(undefined);
    setCheck(check + 1);
    setError(problem);
  }

  return (
    <>
      <Button variant="secondary" size="lg" onClick={google} disabled={!!busy}>
        <Image src="/google.svg" alt="" width={20} height={20} unoptimized />
        {busy === "google" ? "Opening Google…" : "Continue with Google"}
      </Button>
      <p className="text-center text-small text-ink-muted">or</p>
      <form onSubmit={sendEmail} noValidate className="flex flex-col gap-4">
        <TextInput
          label="Your email"
          type="email"
          name="email"
          autoComplete="email"
          placeholder="you@yourbusiness.in"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={emailError}
        />
        <HumanCheck key={check} onToken={setToken} />
        <Button type="submit" size="lg" disabled={!!busy}>
          <Mail size={20} aria-hidden />
          {busy === "email" ? "Sending…" : "Send me a sign-in link"}
        </Button>
      </form>
      {error && (
        <p role="alert" className="font-semibold text-error">
          {error}
        </p>
      )}
    </>
  );
}
