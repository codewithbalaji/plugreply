import { render } from "@testing-library/react";
import { expect, test } from "vitest";
import { useAskBeforeLeaving } from "./SaveBar";

function Form({ isUnsaved }: { isUnsaved: boolean }) {
  useAskBeforeLeaving(isUnsaved);
  return null;
}
/** Whether the browser would ask before it closes the page. */
const asks = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));

test("the browser asks before leaving only while something isn't saved", () => {
  const { rerender, unmount } = render(<Form isUnsaved={false} />);
  expect(asks()).toBe(false);
  rerender(<Form isUnsaved />);
  expect(asks()).toBe(true);
  rerender(<Form isUnsaved={false} />);
  expect(asks()).toBe(false);
  rerender(<Form isUnsaved />);
  unmount();
  expect(asks()).toBe(false);
});
