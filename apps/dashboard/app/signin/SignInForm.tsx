"use client";

import { Button } from "@plugreply/ui/button";
import { TextInput } from "@plugreply/ui/text-input";
import { Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useRef, useState } from "react";
import { GoogleButton } from "../../components/GoogleButton";
import { HumanCheck } from "../../components/HumanCheck";
import {
  type LinkFor,
  rememberEmail,
  sendLink,
  sendPasswordLink,
  signInWithPassword,
} from "../../lib/sign-in";
import { useEmailForm } from "../../lib/use-email-form";

export function SignInForm() {
  const router = useRouter();
  const form = useEmailForm<"password" | "link" | "forgot">();
  const { busy, error } = form;
  // Read when the button is pressed, as the email in useEmailForm.
  const password = useRef<HTMLInputElement>(null);
  const [passwordError, setPasswordError] = useState<string>();

  function withPassword(event: FormEvent) {
    event.preventDefault();
    form.setError(undefined);
    const secret = password.current?.value; // never trimmed: a space can be part of it
    setPasswordError(secret ? undefined : "Enter your password, or get a sign-in link below.");
    if (!secret) return;
    form.tryWith(
      "password",
      (address, token) => signInWithPassword(address, secret, token),
      () => router.replace("/app"),
    );
  }

  const emailSent = (link: LinkFor) => (address: string) => {
    rememberEmail(address, link);
    router.push("/signin/check-email");
  };
  function withLink() {
    setPasswordError(undefined);
    form.tryWith("link", sendLink, emailSent("signin"));
  }
  function forgot() {
    setPasswordError(undefined);
    form.tryWith("forgot", sendPasswordLink, emailSent("password"));
  }

  return (
    <>
      <GoogleButton isOpening={busy === "google"} onClick={form.google} disabled={!!busy} />
      {/* The fields have no `name`: a browser that sends the form before our code runs would put them in the address. */}
      <form onSubmit={withPassword} noValidate className="flex flex-col gap-4">
        <TextInput
          ref={form.email}
          label="Your email"
          type="email"
          autoComplete="email"
          placeholder="you@yourbusiness.in"
          error={form.emailError}
        />
        <TextInput
          ref={password}
          label="Password"
          type="password"
          autoComplete="current-password"
          error={passwordError}
        />
        <HumanCheck key={form.check} onToken={form.setToken} />
        {error && (
          <p role="alert" className="font-semibold text-error">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" disabled={!!busy}>
          {busy === "password" ? "Signing in…" : "Sign in"}
        </Button>
        <Button variant="ghost" onClick={forgot} disabled={!!busy}>
          {busy === "forgot" ? "Sending…" : "Forgot password?"}
        </Button>
      </form>
      <p className="text-ink-muted">No password? We'll email you a link.</p>
      <Button variant="secondary" onClick={withLink} disabled={!!busy}>
        <Mail size={20} aria-hidden />
        {busy === "link" ? "Sending…" : "Send me a sign-in link"}
      </Button>
    </>
  );
}
