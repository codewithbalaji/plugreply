import { act, render } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { HumanCheck } from "./HumanCheck";

const script = () => document.head.querySelector("script[src*=turnstile]");

test("a check that couldn't load says so, and a new one loads it again", async () => {
  const onToken = vi.fn();
  const onFailed = vi.fn();
  const show = (key: number) => <HumanCheck key={key} onToken={onToken} onFailed={onFailed} />;
  const { rerender } = render(show(0));
  const first = script();
  await act(async () => first?.dispatchEvent(new Event("error")));
  expect(onFailed).toHaveBeenCalledExactlyOnceWith(true);
  first?.remove();

  const draw = vi.fn((_: HTMLElement, _options: Record<string, unknown>) => "1");
  window.turnstile = { render: draw, remove: vi.fn() };
  rerender(show(1));
  await act(async () => script()?.dispatchEvent(new Event("load")));
  expect(draw).toHaveBeenCalledOnce();

  // Loaded, but the check itself doesn't work.
  const options = draw.mock.calls[0]?.[1] as { "error-callback": () => boolean };
  expect(options["error-callback"]()).toBe(true);
  expect(onToken).toHaveBeenLastCalledWith(undefined);
  expect(onFailed).toHaveBeenCalledTimes(2);
});
