import { textOn } from "@bellreply/shared/color";
import { lookColors } from "@bellreply/shared/schemas/bot-settings";
import { type CSSProperties, useMemo } from "react";
import { TryChat } from "../try/TryChat";
import { type ShownLook, tryConfig } from "./saved";

const line = "shadow-[0_0_0_1px_var(--border),var(--shadow-lg)]";
const shapes: Record<ShownLook["design"], string> = {
  classic: `rounded-[30px] px-4 ${line}`,
  clean:
    "rounded-[30px] border-3 bg-surface px-[13px] text-ink shadow-[0_0_0_1px_var(--border-strong),var(--shadow-lg)]",
  friendly: `rounded-[30px] px-6 ${line}`,
  bold: `rounded-[6px] border-2 border-ink px-3.5 ${line}`,
};

/**
 * The button that visitors tap, drawn here: the real one belongs to the website around the chat, not to the window.
 * It has the shapes and sizes of apps/widget/loader/style.ts, and gets as wide as on a website of this box's width: 20 px stay
 * free on the side of its corner, and longer text wraps.
 */
function ChatButton({ color, buttonText, position, theme, design }: ShownLook) {
  const name = lookColors.find((ready) => ready.color === color)?.name ?? "Your own colour";
  const words = buttonText ? `“${buttonText}”` : "only the icon";
  // In Clean the owner's colour is only the edge.
  const colors: CSSProperties =
    design === "clean" ? { borderColor: color } : { backgroundColor: color, color: textOn(color) };
  return (
    <div
      role="img"
      aria-label={`The button on your website: ${name}, ${words}, bottom ${position}`}
      className={`flex overflow-hidden rounded-lg border border-border bg-surface-sunken py-5 ${position === "left" ? "justify-start pl-5" : "justify-end pr-5"}`}
    >
      <span
        data-theme={theme === "auto" ? undefined : theme}
        className={`flex h-15 min-w-15 items-center justify-center text-center font-[family-name:system-ui] leading-none font-semibold ${shapes[design]}`}
        style={colors}
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="size-7 fill-none stroke-current stroke-2"
          strokeLinejoin="round"
        >
          <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12z" />
        </svg>
        {buttonText && <span className="ml-2">{buttonText}</span>}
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
