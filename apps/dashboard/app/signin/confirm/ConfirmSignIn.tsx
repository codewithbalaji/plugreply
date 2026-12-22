"use client";

import { Button, buttonClass } from "@plugreply/ui/button";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { supabase } from "../../../lib/supabase";

/**
 * Where the link in the email lands. Some email apps open links by themselves to check them, which would use up
 * a link that works once. So nothing happens until the owner taps the button.
 * The code is after the # in the link, so it never reaches our server or its logs.
 */
export function ConfirmSignIn() {
  const router = useRouter();
  const [state, setState] = useState<"ready" | "busy" | "expired">("ready");

  async function signIn() {
    setState("busy");
    const code = new URLSearchParams(location.hash.slice(1)).get("token_hash");
    const { error } = code
      ? await supabase().auth.verifyOtp({ token_hash: code, type: "email" })
      : { error: true };
    if (error) setState("expired");
    else router.replace("/app");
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
      <p>Tap the button to finish signing in.</p>
      <Button size="lg" onClick={signIn} disabled={state === "busy"}>
        {state === "busy" ? "Signing in…" : "Sign in"}
      </Button>
    </>
  );
}
