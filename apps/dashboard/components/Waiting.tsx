import { notYetKinds } from "@bellreply/shared/schemas/welcome";
import { Button, buttonClass } from "@bellreply/ui/button";
import Link from "next/link";
import { useState } from "react";
import { useOwner } from "./Owner";
import { Screen } from "./Screen";
import { SignOut } from "./SignOut";
import { WelcomeForm } from "./WelcomeForm";

/** What an owner sees who is through the welcome page, until Balaji lets them in. Only Settings opens too. */
export function Waiting() {
  const { answers } = useOwner();
  const [isChanging, setIsChanging] = useState(false);

  if (isChanging) {
    return (
      <Screen key="change" title="Change your answers">
        <WelcomeForm before={answers}>
          <Button variant="ghost" onClick={() => setIsChanging(false)}>
            Go back
          </Button>
        </WelcomeForm>
      </Screen>
    );
  }
  const isNotYet = !!answers?.kind && notYetKinds.includes(answers.kind);
  const needsWebsite = !isNotYet && !answers?.website;
  const [title, words] = isNotYet
    ? [
        "We can't take clinics, schools and coaching centres yet.",
        "We keep your place for 90 days and write to you if that changes.",
      ]
    : needsWebsite
      ? ["BellReply works on a website.", "When you have one, type it here."]
      : [
          "Your account is ready. Now it's our turn.",
          "We let businesses in one after the other. You get an email when you can start. It can take some days. We keep your place for 90 days.",
        ];
  return (
    <Screen key="waiting" title={title}>
      <p>{words}</p>
      <Button
        variant={needsWebsite ? "primary" : "secondary"}
        size={needsWebsite ? "lg" : "md"}
        onClick={() => setIsChanging(true)}
      >
        Change my answers
      </Button>
      <Link href="/app/settings" className={buttonClass({ variant: "secondary" })}>
        Settings
      </Link>
      <Link href="/help" className={buttonClass({ variant: "secondary" })}>
        Help
      </Link>
      <SignOut />
    </Screen>
  );
}
