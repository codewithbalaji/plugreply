"use client";

import { limits } from "@bellreply/shared/limits";
import type { DeleteAccountResponse } from "@bellreply/shared/schemas/deleting";
import type { MyPlan } from "@bellreply/shared/schemas/plan";
import { Button, buttonClass } from "@bellreply/ui/button";
import { Card } from "@bellreply/ui/card";
import Link from "next/link";
import { useState } from "react";
import { DeleteBox, KeepEnquiries } from "../../../../components/DeleteBox";
import { useOwner } from "../../../../components/Owner";
import { usePlan } from "../../../../components/PlanNotice";
import { SignOut } from "../../../../components/SignOut";
import { ThemeSwitch } from "../../../../components/ThemeSwitch";
import { env } from "../../../../env";
import { canDelete } from "../../../../lib/deleting";
import { feedbackLink } from "../../../../lib/feedback";
import { planWords } from "../plan/words";
import { News } from "./News";
import { Password } from "./Password";

export default function Settings() {
  const { email, bot, isWaiting, accountDeleted } = useOwner();
  const { plan } = usePlan();
  const feedback = feedbackLink(env.NEXT_PUBLIC_FEEDBACK_WHATSAPP);
  const [deleting, setDeleting] = useState(false);

  return (
    <div className="flex w-full max-w-2xl flex-col gap-5">
      <h1 className="font-heading text-h1">Settings</h1>
      {!isWaiting && (
        <Card className="flex flex-col items-start gap-4">
          <div>
            <h2 className="font-heading text-h3">Plan and billing</h2>
            <p>{plan ? `${planWords(plan)}.` : "Your plan, and the messages you have left."}</p>
          </div>
          <Link href="/app/plan" className={buttonClass({ variant: "secondary" })}>
            See your plan
          </Link>
        </Card>
      )}
      <Card className="flex flex-col items-start gap-4">
        <div className="w-full">
          <p className="text-small text-ink-muted">You're signed in as</p>
          <p className="font-semibold break-words">{email}</p>
        </div>
        <SignOut />
      </Card>
      <Password />
      <News />
      <Card className="flex items-center justify-between gap-4">
        <h2 className="font-heading text-h3">Light or dark</h2>
        <ThemeSwitch />
      </Card>
      <Card className="flex flex-col items-start gap-4">
        <div>
          <h2 className="font-heading text-h3">Help</h2>
          <p>Short answers, and how to write to us.</p>
        </div>
        <Link href="/help" className={buttonClass({ variant: "secondary" })}>
          Open Help
        </Link>
      </Card>
      <Card className="flex flex-col items-start gap-4">
        <h2 className="font-heading text-h3">About BellReply</h2>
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
      {canDelete() && (
        <Button variant="ghost" className="self-start" onClick={() => setDeleting(true)}>
          Delete my account
        </Button>
      )}
      {deleting && (
        <DeleteBox<DeleteAccountResponse>
          what="account"
          method="POST"
          path="/api/account/delete"
          done={({ deletedAt }) => accountDeleted(deletedAt)}
          close={() => setDeleting(false)}
        >
          <p>
            Your bot leaves your website within a minute. After {limits.keepDays} days we delete
            your bot, chats, enquiries and your sign-in. Until then you can sign in and change your
            mind.
          </p>
          <PlanEnds plan={plan} />
          {bot && <KeepEnquiries />}
        </DeleteBox>
      )}
    </div>
  );
}

/** Nothing for somebody who pays nothing. While we couldn't load the plan, it says so for any. */
function PlanEnds({ plan }: { plan?: MyPlan }) {
  if (plan && plan.plan_source !== "subscription") return null;
  return (
    <p>
      {plan ? `Your ${plan.plan_name} plan ends now.` : "If you have a paid plan, it ends now."} You
      won't pay again, and there is no money back for the rest of the month.
    </p>
  );
}
