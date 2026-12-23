"use client";

import { Logo } from "../../../components/Logo";
import { useOwner } from "../../../components/Owner";
import { WebsiteForm } from "../../../components/WebsiteForm";
import { send } from "../../../lib/send";

export default function Setup() {
  const { reload } = useOwner();
  async function save(website: string) {
    const error = await send("POST", "/api/bots", { website, mayUse: true });
    // OwnerGate sees the bot and goes on to the progress. After an error too: the answer can get lost, or
    // another tab made the bot. Without a bot this screen stays as it is.
    reload();
    return error;
  }
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-8 px-4 py-6">
      <Logo />
      <div className="flex flex-col gap-5">
        <h1 className="font-heading text-h1">What's your website address?</h1>
        <p className="text-ink-muted">Your chatbot will learn from this website.</p>
        <WebsiteForm save={save} />
      </div>
    </main>
  );
}
