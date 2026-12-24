import { textOn } from "@plugreply/shared/color";
import { lookColors } from "@plugreply/shared/schemas/bot-settings";
import { useMemo } from "react";
import { TryChat } from "../try/TryChat";
import { type ShownLook, tryConfig } from "./saved";

/**
 * The button that visitors tap, drawn here: the real one belongs to the website around the chat, not to the window.
 * Its sizes are in apps/widget/loader/style.ts.
 */
function ChatButton({ color, buttonText, position, theme }: ShownLook) {
  const name = lookColors.find((ready) => ready.color === color)?.name ?? "Your own colour";
  const words = buttonText ? `“${buttonText}”` : "only the icon";
  return (
    <div
      role="img"
      aria-label={`The button on your website: ${name}, ${words}, bottom ${position}`}
      className={`flex overflow-hidden rounded-lg border border-border bg-surface-sunken p-5 ${position === "left" ? "justify-start" : "justify-end"}`}
    >
      <span
        data-theme={theme === "auto" ? undefined : theme}
        className="flex h-15 min-w-15 items-center justify-center gap-2 rounded-full border border-border px-4 font-semibold whitespace-nowrap shadow-lg"
        style={{ backgroundColor: color, color: textOn(color) }}
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="size-7 shrink-0 fill-none stroke-current stroke-2"
          strokeLinejoin="round"
        >
          <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12z" />
        </svg>
        {buttonText}
      </span>
    </div>
  );
}

/** How visitors will see it: the real chat window, and the button. `look` isn't saved yet, but it can be shown. */
export function LookPreview(props: { publicKey: string; look: ShownLook; showPoweredBy: boolean }) {
  const { publicKey, look, showPoweredBy } = props;
  // A new one only when something changed, because each goes to the window.
  const config = useMemo(() => tryConfig(look, showPoweredBy), [look, showPoweredBy]);
  return (
    <>
      <TryChat
        publicKey={publicKey}
        config={config}
        title="Preview of your chat"
        opening="Opening the preview…"
        problem="The preview isn't there right now. You can still change and save everything."
        fresh
        className="h-112 lg:h-[calc(100dvh-22rem)] lg:max-h-150 lg:min-h-96"
      />
      <ChatButton {...look} />
    </>
  );
}
