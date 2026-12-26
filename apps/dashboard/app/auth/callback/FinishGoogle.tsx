"use client";

import { buttonClass } from "@plugreply/ui/button";
import { isAuthImplicitGrantRedirectError } from "@supabase/supabase-js";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AskForInvitation } from "../../../components/ByInvitation";
import { notInvited, signUpsClosed } from "../../../lib/sign-in";
import { supabase } from "../../../lib/supabase";

const words = {
  error: "Google sign-in didn't finish. Please try again.",
  notInvited,
  password:
    "This link didn't work. It works once, and only on the phone or computer where you asked for it. You can sign in with a sign-in link instead.",
};

/**
 * Google sends the owner back here. The Supabase client swaps the code in the address for a sign-in by itself.
 * So does the link in Supabase's standard email for a password (lib/sign-in.ts), but only in the browser that asked.
 */
export function FinishGoogle() {
  const router = useRouter();
  const [failed, setFailed] = useState<"error" | "notInvited" | "password">();

  useEffect(() => {
    async function finish() {
      const toPassword = new URLSearchParams(location.search).get("to") === "password";
      const { auth } = supabase();
      const { error } = await auth.initialize();
      const { data } = await auth.getSession();
      if (!error && data.session) router.replace(toPassword ? "/signin/password" : "/app");
      else {
        // What Supabase refused stands in the address, and its library puts it here.
        const code = isAuthImplicitGrantRedirectError(error) && error.details?.code;
        if (toPassword) setFailed("password");
        else setFailed(code === signUpsClosed ? "notInvited" : "error");
      }
    }
    finish();
  }, [router]);

  if (!failed) return <p role="status">One moment…</p>;
  return (
    <>
      <p role="alert">{words[failed]}</p>
      {failed === "notInvited" && <AskForInvitation />}
      <Link href="/signin" className={buttonClass({ size: "lg" })}>
        Back to sign in
      </Link>
    </>
  );
}
