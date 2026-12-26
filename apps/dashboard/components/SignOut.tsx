import { Button } from "@bellreply/ui/button";
import { useState } from "react";
import { supabase } from "../lib/supabase";

/** Signs out on every phone and computer. */
export function SignOut() {
  const [state, setState] = useState<"ready" | "busy" | "failed">("ready");

  async function signOut() {
    setState("busy");
    const { error } = await supabase().auth.signOut({ scope: "global" });
    if (error) setState("failed"); // when it works, OwnerGate goes to sign-in
  }

  return (
    <>
      <Button variant="secondary" onClick={signOut} disabled={state === "busy"}>
        {state === "busy" ? "Signing out…" : "Sign out everywhere"}
      </Button>
      <p className="text-small text-ink-muted">This signs you out on every phone and computer.</p>
      {state === "failed" && (
        <p role="alert" className="font-semibold text-error">
          We couldn't sign you out. Check your internet and try again.
        </p>
      )}
    </>
  );
}
