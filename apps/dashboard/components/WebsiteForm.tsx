"use client";

import { createBotRequest } from "@bellreply/shared/schemas/bots";
import { Button } from "@bellreply/ui/button";
import { Checkbox } from "@bellreply/ui/checkbox";
import { TextInput } from "@bellreply/ui/text-input";
import { type FormEvent, useState } from "react";

/** The one question before we read a website. */
export function MayUse(props: {
  ticked: boolean;
  onTick: (ticked: boolean) => void;
  error?: string;
}) {
  return (
    <Checkbox
      checked={props.ticked}
      onChange={(event) => props.onTick(event.target.checked)}
      error={props.error}
    >
      This is my website, or I'm allowed to use it for my bot.
    </Checkbox>
  );
}

/**
 * Asks for the website address and if we may use it, in setup and to change it. `save` is only called
 * with the box ticked, and gives back what went wrong.
 */
export function WebsiteForm(props: {
  start?: string;
  save: (website: string) => Promise<string | undefined>;
}) {
  const [website, setWebsite] = useState(props.start ?? "");
  const [error, setError] = useState<string>();
  const [mayUse, setMayUse] = useState(false);
  const [boxError, setBoxError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    const typed = createBotRequest.safeParse({ website, mayUse });
    const wrong = (field: string) =>
      typed.error?.issues.find(({ path }) => path[0] === field)?.message;
    setError(wrong("website"));
    setBoxError(wrong("mayUse"));
    if (!typed.success) return;
    setBusy(true);
    const problem = await props.save(website);
    setError(problem);
    setRefused(!!problem);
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
        onChange={(event) => {
          setWebsite(event.target.value);
          if (refused) setMayUse(false); // that tick was for the address before
          setRefused(false);
        }}
        error={error}
      />
      <MayUse
        ticked={mayUse}
        onTick={(ticked) => {
          setMayUse(ticked);
          setBoxError(undefined);
        }}
        error={boxError}
      />
      <Button type="submit" size="lg" disabled={busy}>
        {busy ? "Saving…" : "Start learning"}
      </Button>
    </form>
  );
}
