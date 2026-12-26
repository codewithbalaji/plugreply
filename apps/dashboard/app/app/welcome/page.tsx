"use client";

import { useOwner } from "../../../components/Owner";
import { Screen } from "../../../components/Screen";
import { SignOut } from "../../../components/SignOut";
import { WelcomeForm } from "../../../components/WelcomeForm";

/** Once for every owner, before everything else. OwnerGate leads here, and on from here. */
export default function Welcome() {
  const { bot, email } = useOwner();
  return (
    <Screen title={`Welcome! ${bot ? "Two" : "Three"} quick questions`}>
      <WelcomeForm />
      {/* Nothing else is open yet, so somebody with the wrong email needs a way out here. */}
      <div className="flex w-full flex-col items-start gap-3 border-t border-border pt-5">
        <p className="w-full text-small text-ink-muted">
          You're signed in as <b className="break-words">{email}</b>
        </p>
        <SignOut />
      </div>
    </Screen>
  );
}
