"use client";

import { Button } from "@plugreply/ui/button";
import { TextInput } from "@plugreply/ui/text-input";
import { Mail } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { type FormEvent, useRef, useState } from "react";
import { z } from "zod";
import { HumanCheck } from "../../components/HumanCheck";
import { rememberEmail, sendLink, signInWithPassword } from "../../lib/sign-in";
import { supabase } from "../../lib/supabase";

export function SignInForm() {
  const router = useRouter();
  // Read when a button is pressed, because a password manager can fill them in before React runs.
  const email = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const [token, setToken] = useState<string>();
  const [check, setCheck] = useState(0); // a new number asks for a new token
  const [emailError, setEmailError] = useState<string>();
  const [passwordError, setPasswordError] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<"google" | "password" | "link">();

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

  /** The email and the human check, which both ways need. A check works once, so each try ends with a new one. */
  async function tryWith(
    way: "password" | "link",
    send: (email: string, token: string) => Promise<string | undefined>,
    done: (email: string) => void,
  ) {
    const address = z.email().safeParse(email.current?.value.trim());
    setEmailError(address.success ? undefined : "Enter an email like name@business.in");
    if (!address.success) {
      email.current?.focus(); // the link's button is further down, so the message could be off the screen
      return;
    }
    if (!token) {
      setError("Quick safety check. If you see a box, tick it and try again.");
      return;
    }
    setBusy(way);
    const problem = await send(address.data, token);
    if (!problem) {
      done(address.data);
      return;
    }
    setBusy(undefined);
    setToken(undefined);
    setCheck(check + 1);
    setError(problem);
  }

  function withPassword(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    const secret = password.current?.value; // never trimmed: a space can be part of it
    setPasswordError(secret ? undefined : "Enter your password, or get a sign-in link below.");
    if (!secret) return;
    tryWith(
      "password",
      (address, token) => signInWithPassword(address, secret, token),
      () => router.replace("/app"),
    );
  }

  function withLink() {
    setError(undefined);
    setPasswordError(undefined);
    tryWith("link", sendLink, (address) => {
      rememberEmail(address);
      router.push("/signin/check-email");
    });
  }

  return (
    <>
      <Button variant="secondary" size="lg" onClick={google} disabled={!!busy}>
        <Image src="/google.svg" alt="" width={20} height={20} unoptimized />
        {busy === "google" ? "Opening Google…" : "Continue with Google"}
      </Button>
      <p className="text-center text-small text-ink-muted">or</p>
      {/* The fields have no `name`: a browser that sends the form before our code runs would put them in the address. */}
      <form onSubmit={withPassword} noValidate className="flex flex-col gap-4">
        <TextInput
          ref={email}
          label="Your email"
          type="email"
          autoComplete="email"
          placeholder="you@yourbusiness.in"
          error={emailError}
        />
        <TextInput
          ref={password}
          label="Password"
          type="password"
          autoComplete="current-password"
          error={passwordError}
        />
        <HumanCheck key={check} onToken={setToken} />
        {error && (
          <p role="alert" className="font-semibold text-error">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" disabled={!!busy}>
          {busy === "password" ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      <p className="text-ink-muted">No password, or forgot it? We'll email you a link.</p>
      <Button variant="secondary" onClick={withLink} disabled={!!busy}>
        <Mail size={20} aria-hidden />
        {busy === "link" ? "Sending…" : "Send me a sign-in link"}
      </Button>
    </>
  );
}
