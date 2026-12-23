"use client";

import { createBotRequest } from "@plugreply/shared/schemas/bots";
import { Button } from "@plugreply/ui/button";
import { TextInput } from "@plugreply/ui/text-input";
import { type FormEvent, useState } from "react";

/** Asks for the website address, in setup and to change it. `save` gives back what went wrong. */
export function WebsiteForm(props: {
  start?: string;
  save: (website: string) => Promise<string | undefined>;
}) {
  const [website, setWebsite] = useState(props.start ?? "");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    const typed = createBotRequest.safeParse({ website });
    setError(typed.error?.issues[0]?.message);
    if (!typed.success) return;
    setBusy(true);
    const problem = await props.save(website);
    setError(problem);
    if (problem) setBusy(false); // when it worked, the screen moves on
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-5">
      <TextInput
        label="Website address"
        hint="The address people type to visit your website."
        name="website"
        inputMode="url"
        autoComplete="url"
        autoCapitalize="none"
        placeholder="yourbusiness.in"
        value={website}
        onChange={(event) => setWebsite(event.target.value)}
        error={error}
      />
      <Button type="submit" size="lg" disabled={busy}>
        {busy ? "Saving…" : "Start learning"}
      </Button>
    </form>
  );
}
