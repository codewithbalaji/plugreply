"use client";

import { Button } from "@plugreply/ui/button";
import { TextInput } from "@plugreply/ui/text-input";
import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { AskForInvitation } from "../../components/ByInvitation";
import { GoogleButton } from "../../components/GoogleButton";
import { HumanCheck } from "../../components/HumanCheck";
import { notInvited, rememberEmail, sendLink } from "../../lib/sign-in";
import { useEmailForm } from "../../lib/use-email-form";

/** No password here: whoever types somebody else's email could wait until that person opens our link (docs/05). */
export function SignUpForm() {
  const router = useRouter();
  const form = useEmailForm<"link">();
  const { busy, error } = form;

  function signUp(event: FormEvent) {
    event.preventDefault();
    form.tryWith("link", sendLink, (address) => {
      rememberEmail(address, "signup");
      router.push("/signin/check-email");
    });
  }

  return (
    <>
      <GoogleButton isOpening={busy === "google"} onClick={form.google} disabled={!!busy} />
      {/* No `name`, as on the sign-in page. */}
      <form onSubmit={signUp} noValidate className="flex flex-col gap-4">
        <TextInput
          ref={form.email}
          label="Your email"
          type="email"
          autoComplete="email"
          placeholder="you@yourbusiness.in"
          error={form.emailError}
        />
        <HumanCheck key={form.check} onToken={form.setToken} />
        {error && (
          <p role="alert" className="font-semibold text-error">
            {error}
          </p>
        )}
        {error === notInvited && <AskForInvitation />}
        <Button type="submit" size="lg" disabled={!!busy}>
          {busy === "link" ? "Sending…" : "Send me the link"}
        </Button>
      </form>
    </>
  );
}
