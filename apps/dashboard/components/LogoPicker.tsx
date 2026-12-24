"use client";

import { textOn } from "@plugreply/shared/color";
import { firstLetters } from "@plugreply/shared/letters";
import type { LogoResponse } from "@plugreply/shared/schemas/logos";
import { Button } from "@plugreply/ui/button";
import { useEffect, useId, useRef, useState } from "react";
import { env } from "../env";
import { smallLogo } from "../lib/logo";
import { ask } from "../lib/send";

type Props = {
  botId: string;
  /** bots.look.logoUrl: a path on the chat server, or null. */
  logoUrl: string | null;
  /** For the first letters, which stand there without a logo. */
  storeName: string;
  name: string;
  color: string;
  /** The new logo, or null. Nothing is saved yet: that is the form's part. */
  onChange: (logoUrl: string | null) => void;
};
type State = {
  step: "ready" | "busy" | "failed";
  /** Said to the owner. */
  words?: string;
  /** The small picture that didn't arrive, for Try again. */
  png?: string;
};

/** The bot's logo: choose one, or remove it. The picture is made small on this phone and sent at once. */
export function LogoPicker({ botId, logoUrl, storeName, name, color, onChange }: Props) {
  const [{ step, words, png }, setState] = useState<State>({ step: "ready" });
  const [loaded, setLoaded] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const title = useId();
  const isBusy = step === "busy";

  // The buttons are off while a picture is sent, and Remove and Try again go away. That takes the focus with it.
  useEffect(() => {
    if (words && !isBusy && document.activeElement === document.body) chooseButton.current?.focus();
  }, [words, isBusy]);

  async function send(png: string) {
    setState({ step: "busy", words: "Sending your logo…" });
    const { data, error } = await ask<LogoResponse>("POST", "/api/uploads/logo", { botId, png });
    if (error !== undefined) return setState({ step: "failed", words: error, png });
    setState({ step: "ready", words: "Your logo is ready. Save to show it to visitors." });
    onChange(data.logoUrl);
  }

  async function choose(file: File) {
    setState({ step: "busy", words: "Opening your picture…" });
    const small = await smallLogo(file);
    if (small.error !== undefined) return setState({ step: "failed", words: small.error });
    await send(small.png);
  }

  return (
    <fieldset aria-labelledby={title} className="flex min-w-0 flex-col gap-3">
      <p id={title} className="text-label">
        Logo
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <span
          aria-hidden="true"
          className="relative flex size-14 shrink-0 items-center justify-center rounded-lg border border-border-strong font-heading text-body-lg font-extrabold"
          style={{ backgroundColor: color, color: textOn(color) }}
        >
          {firstLetters(storeName) || firstLetters(name)}
          {logoUrl && (
            // biome-ignore lint/performance/noImgElement: it is small already, and comes from the chat server
            <img
              key={logoUrl}
              src={`${env.NEXT_PUBLIC_CHAT_URL}${logoUrl}`}
              alt=""
              onLoad={() => setLoaded(logoUrl)}
              className={`absolute inset-0 size-full rounded-[inherit] bg-white object-contain p-1 ${loaded === logoUrl ? "" : "invisible"}`}
            />
          )}
        </span>
        <input
          ref={input}
          type="file"
          // With this list an iPhone turns its own photos into JPEG.
          accept="image/png,image/jpeg,image/webp"
          aria-label="Choose a picture for your logo"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = ""; // the same file can be chosen again
            if (file) choose(file);
          }}
        />
        <Button
          ref={chooseButton}
          variant="secondary"
          disabled={isBusy}
          onClick={() => input.current?.click()}
        >
          Choose a picture
        </Button>
        {logoUrl && (
          <Button
            variant="ghost"
            aria-label="Remove the logo"
            disabled={isBusy}
            onClick={() => {
              setState({ step: "ready", words: "Logo removed. Save to change it for visitors." });
              onChange(null);
            }}
          >
            Remove
          </Button>
        )}
      </div>
      {step === "failed" && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-small font-semibold text-error">
            {words}
          </p>
          {png && (
            <Button variant="secondary" onClick={() => send(png)}>
              Try again
            </Button>
          )}
        </div>
      )}
      <p role="status" className="text-small text-ink-muted">
        {step === "failed" ? "" : words}
      </p>
      <p className="text-small text-ink-muted">
        It stands at the top of the chat. Without one, visitors see your first letters. PNG, JPEG or
        WebP, up to 10 MB.
      </p>
    </fieldset>
  );
}
