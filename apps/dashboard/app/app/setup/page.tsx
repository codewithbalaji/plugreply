"use client";

import { buttonClass } from "@bellreply/ui/button";
import Link from "next/link";
import { useOwner } from "../../../components/Owner";
import { SignOut } from "../../../components/SignOut";
import { WebsiteForm } from "../../../components/WebsiteForm";
import { useFocus } from "../../../lib/focus";
import { send } from "../../../lib/send";
import { StepTop } from "./StepTop";

export default function Setup() {
  const { answers, email, reload, botIsDeleted } = useOwner();
  async function save(website: string) {
    const error = await send("POST", "/api/bots", { website, mayUse: true });
    // OwnerGate sees the bot and goes on to the progress. After an error too: the answer can get lost, or
    // another tab made the bot. Without a bot this screen stays as it is.
    reload();
    return error;
  }
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-8 px-4 py-6">
      <StepTop step={1} />
      {botIsDeleted && <BotIsDeleted />}
      <div className="flex flex-col gap-5">
        <h1 className="font-heading text-h1">What's your website address?</h1>
        <p className="text-ink-muted">Your chatbot will learn from this website.</p>
        <WebsiteForm start={answers?.website ?? undefined} save={save} />
      </div>
      <Link href="/app/settings" className={`${buttonClass({ variant: "ghost" })} self-start`}>
        Settings
      </Link>
      {/* A saved password can open another account than the owner meant. */}
      <div className="flex flex-col items-start gap-3 border-t border-border pt-5">
        <p className="w-full text-small text-ink-muted">
          You're signed in as <b className="break-words">{email}</b>. Not you?
        </p>
        <SignOut />
      </div>
    </main>
  );
}

function BotIsDeleted() {
  const note = useFocus<HTMLParagraphElement>();
  return (
    <p
      ref={note}
      tabIndex={-1}
      className="rounded-lg border border-border bg-surface p-4 outline-none"
    >
      Your bot is deleted. You can take our line out of your website. If it stays there, it does
      nothing.
    </p>
  );
}
