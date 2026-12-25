import type { KeepAccountResponse } from "@plugreply/shared/schemas/deleting";
import { Button } from "@plugreply/ui/button";
import { type ReactNode, useState } from "react";
import { lastDay } from "../lib/deleting";
import { useFocus } from "../lib/focus";
import { ask } from "../lib/send";
import { Logo } from "./Logo";
import { Problem } from "./PaymentPage";
import { SignOut } from "./SignOut";

function Screen({ title, children }: { title: string; children: ReactNode }) {
  const heading = useFocus<HTMLHeadingElement>();
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col items-start gap-8 px-4 py-6">
      <Logo />
      <div className="flex flex-col items-start gap-5">
        <h1 ref={heading} tabIndex={-1} className="font-heading text-h1 outline-none">
          {title}
        </h1>
        {children}
      </div>
    </main>
  );
}

/** All that an owner sees while the account waits to be deleted. */
export function DeletedAccount(props: {
  deletedAt: string;
  kept: (answer: KeepAccountResponse) => void;
  /** Perhaps it was kept all the same: loads the account again. */
  reload: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function keep() {
    setBusy(true);
    setError(undefined);
    const { data, error } = await ask<KeepAccountResponse>("POST", "/api/account/keep");
    if (data) return props.kept(data);
    setBusy(false);
    setError(error);
    props.reload();
  }

  return (
    <Screen title={`Your account will be deleted after ${lastDay(props.deletedAt)}.`}>
      <p>Your bot is off your website. Changed your mind?</p>
      <Button size="lg" disabled={busy} onClick={keep}>
        {busy ? "One moment…" : "Keep my account"}
      </Button>
      <Problem>{error}</Problem>
      <SignOut />
    </Screen>
  );
}

/** Once, after the owner kept the account. */
export function KeptAccount(props: { hasBot: boolean; wasPaid: boolean; goOn: () => void }) {
  return (
    <Screen title="Your account is back.">
      {props.hasBot && <p>Your bot shows on your website again within a minute.</p>}
      {props.wasPaid && <p>You're on the Free plan now.</p>}
      <Button size="lg" onClick={props.goOn}>
        Open PlugReply
      </Button>
    </Screen>
  );
}
