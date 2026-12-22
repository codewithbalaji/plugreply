"use client";

import type { ApiError } from "@plugreply/shared/errors";
import { createBotRequest } from "@plugreply/shared/schemas/bots";
import { Button } from "@plugreply/ui/button";
import { TextInput } from "@plugreply/ui/text-input";
import { type FormEvent, useState } from "react";
import { useOwner } from "../../../components/Owner";

export function WebsiteForm() {
  const { reload } = useOwner();
  const [website, setWebsite] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    const typed = createBotRequest.safeParse({ website });
    setError(typed.error?.issues[0]?.message);
    if (!typed.success) return;
    setBusy(true);
    try {
      const response = await fetch("/api/bots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ website }),
      });
      if (response.ok) return reload(); // OwnerGate sees the bot and goes to Home
      const { error } = (await response.json()) as ApiError;
      setError(error.message);
    } catch {
      setError("We couldn't save your website. Check your internet and try again.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-5">
      <h1 className="font-heading text-h1">What's your website address?</h1>
      <p className="text-ink-muted">
        Your bot will answer shoppers from what is on your website: products, delivery and returns.
      </p>
      <TextInput
        label="Website address"
        hint="The address shoppers type to visit your store."
        name="website"
        inputMode="url"
        autoComplete="url"
        autoCapitalize="none"
        placeholder="yourstore.in"
        value={website}
        onChange={(event) => setWebsite(event.target.value)}
        error={error}
      />
      <Button type="submit" size="lg" disabled={busy}>
        {busy ? "Saving…" : "Add my website"}
      </Button>
    </form>
  );
}
