"use client";

import { textOn } from "@bellreply/shared/color";
import { firstLetters } from "@bellreply/shared/letters";
import { limits } from "@bellreply/shared/limits";
import type { LogoResponse } from "@bellreply/shared/schemas/logos";
import { Button } from "@bellreply/ui/button";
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
  /** True from the moment a picture is picked until it has arrived or failed. */
  onSending: (isSending: boolean) => void;
};
type State = {
  step: "ready" | "busy" | "failed";
  /** Said to the owner. */
  words?: string;
  /** The small picture that didn't arrive, for Try again. */
  png?: string;
};

/** The bot's logo: choose one, or remove it. The picture is made small on this phone and sent at once. */
export function LogoPicker(props: Props) {
  const { botId, logoUrl, storeName, name, color, onChange, onSending } = props;
  // The owner can go on typing while a picture is sent. An older onChange would bring back the form from before.
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  });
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
    onSending(true);
    setState({ step: "busy", words: "Sending your logo…" });
    const { data, error } = await ask<LogoResponse>("POST", "/api/uploads/logo", { botId, png });
    onSending(false);
    if (error !== undefined) return setState({ step: "failed", words: error, png });
    setState({ step: "ready", words: "The preview shows your new logo." });
    latest.current(data.logoUrl);
  }

  async function choose(file: File) {
    onSending(true);
    setState({ step: "busy", words: "Opening your picture…" });
    const small = await smallLogo(file);
    if (small.error === undefined) return send(small.png);
    onSending(false);
    setState({ step: "failed", words: small.error });
  }

  return (
    <fieldset aria-labelledby={title} className="flex min-w-0 flex-col gap-3">
      <p id={title} className="text-label">
        Logo
      </p>
      <div className="flex items-start gap-3">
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
              className={`absolute inset-0 size-full rounded-[inherit] bg-[#fff] object-contain p-1 ${loaded === logoUrl ? "" : "invisible"}`}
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
        <div className="flex flex-wrap gap-x-3">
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
                setState({ step: "ready", words: "Visitors will see your first letters." });
                onChange(null);
              }}
            >
              Remove
            </Button>
          )}
        </div>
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
        It stands at the top of the chat, on white, so a white logo can't be seen. Without a logo,
        visitors see your first letters. PNG, JPEG or WebP, up to {limits.logoFileBytes / 1024 ** 2}{" "}
        MB.
      </p>
    </fieldset>
  );
}
