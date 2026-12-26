"use client";

import { Button, buttonClass } from "@plugreply/ui/button";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { hasPassword, isNewOwner } from "../../../lib/password";
import { supabase } from "../../../lib/supabase";

const inLink = (name: string) => new URLSearchParams(location.hash.slice(1)).get(name);

/**
 * Where the link in the email lands. Some email apps open links by themselves to check them, which would use up
 * a link that works once. So nothing happens until the owner taps the button.
 * The code is after the # in the link, so it never reaches our server or its logs.
 * The link for choosing a password goes on to that screen. So does the first link of a new owner.
 */
export function ConfirmSignIn() {
  const router = useRouter();
  const [state, setState] = useState<"ready" | "busy" | "expired">("ready");
  const [toPassword, setToPassword] = useState(false);
  useEffect(() => setToPassword(inLink("to") === "password"), []);

  async function signIn() {
    setState("busy");
    const code = inLink("token_hash");
    const { error } = code
      ? await supabase().auth.verifyOtp({ token_hash: code, type: "email" })
      : { error: true };
    if (error) {
      setState("expired");
      return;
    }
    const choose = toPassword || ((await isNewOwner()) && (await hasPassword()) === false);
    router.replace(choose ? "/signin/password" : "/app");
  }

  if (state === "expired") {
    return (
      <>
        <p role="alert">This link didn't work. Please get a new one.</p>
        <Link href="/signin" className={buttonClass({ size: "lg" })}>
          Get a new link
        </Link>
      </>
    );
  }
  return (
    <>
      <p>
        {toPassword
          ? "Tap the button to choose your password."
          : "Tap the button to finish signing in."}
      </p>
      <Button size="lg" onClick={signIn} disabled={state === "busy"}>
        {state === "busy" ? "Signing in…" : toPassword ? "Choose a password" : "Sign in"}
      </Button>
    </>
  );
}
