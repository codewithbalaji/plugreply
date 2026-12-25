"use client";

import { buttonClass } from "@plugreply/ui/button";
import { isAuthImplicitGrantRedirectError } from "@supabase/supabase-js";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AskForInvitation } from "../../../components/ByInvitation";
import { notInvited, signUpsClosed } from "../../../lib/sign-in";
import { supabase } from "../../../lib/supabase";

/** Google sends the owner back here. The Supabase client swaps the code in the address for a sign-in by itself. */
export function FinishGoogle() {
  const router = useRouter();
  const [failed, setFailed] = useState<"error" | "notInvited">();

  useEffect(() => {
    async function finish() {
      const { auth } = supabase();
      const { error } = await auth.initialize();
      const { data } = await auth.getSession();
      if (!error && data.session) router.replace("/app");
      else {
        // What Supabase refused stands in the address, and its library puts it here.
        const code = isAuthImplicitGrantRedirectError(error) && error.details?.code;
        setFailed(code === signUpsClosed ? "notInvited" : "error");
      }
    }
    finish();
  }, [router]);

  if (!failed) return <p role="status">One moment…</p>;
  return (
    <>
      <p role="alert">
        {failed === "notInvited" ? notInvited : "Google sign-in didn't finish. Please try again."}
      </p>
      {failed === "notInvited" && <AskForInvitation />}
      <Link href="/signin" className={buttonClass({ size: "lg" })}>
        Back to sign in
      </Link>
    </>
  );
}
