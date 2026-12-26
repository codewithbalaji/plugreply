"use client";

import { limits } from "@bellreply/shared/limits";
import { Button, buttonClass } from "@bellreply/ui/button";
import { TextInput } from "@bellreply/ui/text-input";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { isNewOwner, savePassword } from "../../../lib/password";
import { supabase } from "../../../lib/supabase";

/** Our link has just signed the owner in. A new owner goes on to the welcome page, everybody else reads that it worked. */
export function ChoosePassword() {
  const router = useRouter();
  const [email, setEmail] = useState<string>();
  const password = useRef<HTMLInputElement>(null); // a password manager can fill it in without React
  const [isShown, setIsShown] = useState(false);
  const [error, setError] = useState<string>();
  const [state, setState] = useState<"ready" | "busy" | "saved">("ready");

  useEffect(() => {
    supabase()
      .auth.getSession()
      .then(({ data }) => {
        if (data.session) setEmail(data.session.user.email ?? "");
        else router.replace("/signin");
      });
  }, [router]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (state === "busy") return;
    setState("busy");
    setError(undefined);
    const problem = await savePassword(password.current?.value ?? "");
    if (problem) {
      setError(problem);
      setState("ready");
      password.current?.focus();
    } else if (await isNewOwner()) router.replace("/app");
    else setState("saved");
  }

  if (email === undefined) return <p role="status">One moment…</p>;
  if (state === "saved") {
    return (
      <>
        {/* They can't stay signed in, but what they hold works until it runs out: at most an hour. */}
        <p role="status">
          Your password is saved. All your other devices are signed out within an hour.
        </p>
        <Link href="/app" className={buttonClass({ size: "lg" })}>
          Go to BellReply
        </Link>
      </>
    );
  }
  return (
    <>
      <p className="break-words text-ink-muted">
        For signing in next time with <b>{email}</b>.
      </p>
      {/* The fields have no `name`, as on the sign-in page. */}
      <form onSubmit={save} noValidate className="flex flex-col gap-4">
        {/* Only for password managers: they save the password with this email. */}
        <input type="email" autoComplete="username" value={email} readOnly hidden />
        <div className="relative">
          <TextInput
            ref={password}
            label="New password"
            type={isShown ? "text" : "password"}
            autoComplete="new-password"
            autoCapitalize="none"
            spellCheck={false}
            hint={`At least ${limits.passwordLetters} letters or numbers. Three words are easy to remember.`}
            error={error}
          />
          {/* Its word stands next to the label, and it is tall enough for a thumb without lying over the field. */}
          <button
            type="button"
            aria-label={isShown ? "Hide password" : "Show password"}
            onClick={() => setIsShown(!isShown)}
            className="absolute -top-5.5 right-0 flex h-12 items-end rounded-md px-3 pb-1.5 text-label text-action-text outline-none focus-visible:shadow-focus"
          >
            {isShown ? "Hide" : "Show"}
          </button>
        </div>
        <Button type="submit" size="lg" disabled={state === "busy"}>
          {state === "busy" ? "Saving…" : "Save password"}
        </Button>
      </form>
      <Link href="/app" className={buttonClass({ variant: "ghost" })}>
        Not now, I'll use a link
      </Link>
    </>
  );
}
