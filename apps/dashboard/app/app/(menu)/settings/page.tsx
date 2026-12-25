"use client";

import { Button, buttonClass } from "@plugreply/ui/button";
import { Card } from "@plugreply/ui/card";
import Link from "next/link";
import { useState } from "react";
import { useOwner } from "../../../../components/Owner";
import { usePlan } from "../../../../components/PlanNotice";
import { env } from "../../../../env";
import { feedbackLink } from "../../../../lib/feedback";
import { supabase } from "../../../../lib/supabase";
import { planWords } from "../plan/words";

export default function Settings() {
  const { email } = useOwner();
  const { plan } = usePlan();
  const feedback = feedbackLink(env.NEXT_PUBLIC_FEEDBACK_WHATSAPP);
  const [state, setState] = useState<"ready" | "busy" | "failed">("ready");

  async function signOut() {
    setState("busy");
    const { error } = await supabase().auth.signOut({ scope: "global" });
    if (error) setState("failed"); // when it works, OwnerGate goes to sign-in
  }

  return (
    <>
      <h1 className="font-heading text-h1">Settings</h1>
      <Card className="flex flex-col items-start gap-4">
        <div>
          <h2 className="font-heading text-h3">Plan and billing</h2>
          <p>{plan ? `${planWords(plan)}.` : "Your plan, and the messages you have left."}</p>
        </div>
        <Link href="/app/plan" className={buttonClass({ variant: "secondary" })}>
          See your plan
        </Link>
      </Card>
      <Card className="flex flex-col items-start gap-4">
        <div className="w-full">
          <p className="text-small text-ink-muted">You're signed in as</p>
          <p className="font-semibold break-words">{email}</p>
        </div>
        <Button variant="secondary" onClick={signOut} disabled={state === "busy"}>
          {state === "busy" ? "Signing out…" : "Sign out everywhere"}
        </Button>
        <p className="text-small text-ink-muted">This signs you out on every phone and computer.</p>
        {state === "failed" && (
          <p role="alert" className="font-semibold text-error">
            We couldn't sign you out. Check your internet and try again.
          </p>
        )}
      </Card>
      <Card className="flex flex-col items-start gap-4">
        <h2 className="font-heading text-h3">About PlugReply</h2>
        {feedback && (
          <>
            <p>Is something hard to use, or missing? Write to us on WhatsApp.</p>
            <a
              href={feedback}
              target="_blank"
              rel="noreferrer"
              className={buttonClass({ variant: "secondary" })}
            >
              Tell us what you think
            </a>
          </>
        )}
        <div className="flex flex-wrap gap-3">
          <Link href="/privacy" className={buttonClass({ variant: "ghost" })}>
            Privacy
          </Link>
          <Link href="/terms" className={buttonClass({ variant: "ghost" })}>
            Terms
          </Link>
        </div>
      </Card>
    </>
  );
}
