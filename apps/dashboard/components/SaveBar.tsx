import { type ReactNode, useEffect } from "react";

/** The browser asks before the page is closed or loaded again while something isn't saved. */
export function useAskBeforeLeaving(isUnsaved: boolean) {
  useEffect(() => {
    if (!isUnsaved) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [isUnsaved]);
}

/**
 * The end of a long form in a Card: what happened, then Save. While `stays`, it stays in view at the bottom of the
 * screen, on a phone above the menu. Save stands on the left, so that it doesn't move when words come.
 */
export const SaveBar = ({ stays, children }: { stays: boolean; children: ReactNode }) => (
  <div
    className={`-mx-6 -mb-6 flex flex-row-reverse flex-wrap items-center justify-end gap-3 rounded-b-lg border-t border-border bg-surface px-6 py-4 ${stays ? "sticky bottom-[57px] z-10 lg:bottom-0" : ""}`}
  >
    {children}
  </div>
);

/** On the form: a box that the Tab key reaches doesn't hide under the bar. */
export const aboveSaveBar = "[&_:is(input,textarea)]:scroll-mb-40";
