import { type ChatDesign, textOn } from "@bellreply/shared/color";
import type { CSSProperties } from "react";
import type { ShownLook } from "./saved";

type Shapes = Record<"chat" | "top" | "mark" | "log" | "bot" | "visitor" | "box" | "send", string>;
/** The same as in apps/widget/window/window.css, only small. */
const shapes: Record<ChatDesign, Shapes> = {
  classic: {
    chat: "rounded-lg border-border bg-surface",
    top: "bg-(--bot) text-(--on-bot)",
    mark: "rounded-full bg-(--on-bot)",
    log: "border-b border-border bg-bg",
    bot: "rounded-full border border-border bg-surface px-2",
    visitor: "rounded-full border-border bg-(--bot)",
    box: "rounded-full border-border-strong bg-bg",
    send: "rounded-full border-border",
  },
  clean: {
    chat: "rounded-md border-border bg-surface",
    top: "border-b border-border",
    mark: "rounded-full border border-border bg-(--bot)",
    log: "border-b border-border",
    bot: "",
    visitor: "rounded-sm border-border bg-surface-sunken",
    box: "rounded-[4px] border-border-strong",
    send: "rounded-[4px] border-border-strong",
  },
  friendly: {
    chat: "rounded-xl border-border bg-(--bot)",
    top: "text-(--on-bot)",
    mark: "rounded-full bg-(--on-bot)",
    log: "rounded-t-xl bg-bg",
    bot: "rounded-full bg-surface px-2 shadow-sm",
    visitor: "rounded-full border-border bg-(--bot)",
    box: "rounded-full border-border-strong bg-surface",
    send: "rounded-full border-border",
  },
  bold: {
    chat: "rounded-[4px] border-2 border-ink bg-surface",
    top: "border-b-4 border-(--bot)",
    mark: "rounded-[2px] border border-border bg-(--bot)",
    log: "border-t border-border-strong",
    bot: "rounded-[2px] border-l-3 border-(--bot) bg-surface-sunken px-2",
    visitor: "rounded-[2px] border-border bg-(--bot)",
    box: "rounded-[2px] border-2 border-ink",
    send: "rounded-[2px] border-border-strong",
  },
};

/** A small drawing of a design, in the owner's colour. Its name and a line stand next to it, so nobody needs to see it. */
export function DesignPicture({
  design,
  color,
  theme,
}: Pick<ShownLook, "design" | "color" | "theme">) {
  const { chat, top, mark, log, bot, visitor, box, send } = shapes[design];
  const isFriendly = design === "friendly";
  const line = "rounded-full bg-current";
  const answer = (width: string) => (
    <span className={`flex h-4 shrink-0 items-center ${width} ${bot}`}>
      <span className="h-1 w-full rounded-full bg-ink-muted" />
    </span>
  );
  return (
    <span
      aria-hidden="true"
      data-theme={theme === "auto" ? undefined : theme}
      className={`flex h-32 w-full flex-col overflow-hidden border text-ink ${chat}`}
      style={{ "--bot": color, "--on-bot": textOn(color) } as CSSProperties}
    >
      <span className={`flex flex-col gap-1.5 px-2 py-1.5 ${top}`}>
        <span className="flex items-center gap-1.5">
          <span className={`size-4 ${mark}`} />
          <span className={`h-1.5 w-1/3 ${line}`} />
        </span>
        {isFriendly && <span className={`h-2 w-3/4 ${line}`} />}
      </span>
      <span className={`flex min-h-0 flex-1 flex-col gap-1 overflow-hidden px-2 py-1.5 ${log}`}>
        {!isFriendly && answer("w-1/2")}
        <span className={`h-4 w-2/5 shrink-0 self-end border ${visitor}`} />
        {answer("w-3/4")}
      </span>
      <span className={`flex gap-1 px-2 py-1.5 ${isFriendly ? "bg-bg" : ""}`}>
        <span className={`h-4 flex-1 border ${box}`} />
        <span className={`size-4 border bg-(--bot) ${send}`} />
      </span>
    </span>
  );
}
