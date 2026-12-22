"use client";

import { buttonClass } from "@plugreply/ui/button";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase";

/** Google sends the owner back here. The Supabase client swaps the code in the address for a sign-in by itself. */
export function FinishGoogle() {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    async function finish() {
      const { auth } = supabase();
      const { error } = await auth.initialize();
      const { data } = await auth.getSession();
      if (!error && data.session) router.replace("/app");
      else setFailed(true);
    }
    finish();
  }, [router]);

  if (!failed) return <p role="status">One moment…</p>;
  return (
    <>
      <p role="alert">Google sign-in didn't finish. Please try again.</p>
      <Link href="/signin" className={buttonClass({ size: "lg" })}>
        Back to sign in
      </Link>
    </>
  );
}
