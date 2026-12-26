import { readFileSync } from "node:fs";
import { render } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { SiteHeader } from "../components/SiteHeader";

const script = readFileSync("apps/dashboard/public/theme.js", "utf8"); // vitest runs from the root

/** Loads a page: theme.js with its own storage and device. The listeners of an older page are gone, as in a browser. */
let leave = new AbortController();
function open({ kept = {} as Record<string, string>, device = "light", blocked = false }) {
  leave.abort();
  leave = new AbortController();
  const listen =
    (to: EventTarget) =>
    (name: string, then: EventListener): void =>
      to.addEventListener(name, then, { signal: leave.signal });
  const setting = Object.assign(new EventTarget(), { matches: device === "dark" });
  const no = () => {
    throw new DOMException("no", "SecurityError");
  };
  const storage = {
    getItem: blocked ? no : (name: string) => kept[name] ?? null,
    setItem: blocked ? no : (name: string, value: string) => Object.assign(kept, { [name]: value }),
  };
  const page = { documentElement: document.documentElement, addEventListener: listen(document) };
  new Function("document", "localStorage", "matchMedia", "addEventListener", script)(
    page,
    storage,
    () => setting,
    listen(window),
  );
  return {
    kept,
    theme: () => document.documentElement.dataset.theme,
    changeDevice(to: string) {
      setting.matches = to === "dark";
      setting.dispatchEvent(new Event("change"));
    },
    tap() {
      const { container } = render(<SiteHeader />);
      // On the icon, as a finger does.
      container
        .querySelector("[data-theme-switch] svg")
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    },
  };
}

test("nothing chosen: like the device, also when that changes", () => {
  const page = open({ device: "dark" });
  expect(page.theme()).toBe("dark");
  page.changeDevice("light");
  expect(page.theme()).toBe("light");
  expect(page.kept).toEqual({});
});

test.each([
  ["light", "dark"],
  ["dark", "light"],
])("chosen %s wins over a device that is %s", (chosen, device) => {
  const page = open({ kept: { theme: chosen }, device });
  expect(page.theme()).toBe(chosen);
  page.changeDevice(chosen);
  page.changeDevice(device);
  expect(page.theme()).toBe(chosen);
});

test("something strange in the storage counts as nothing chosen", () => {
  expect(open({ kept: { theme: "blue" }, device: "dark" }).theme()).toBe("dark");
});

test("a tap changes it, and the next page remembers", () => {
  const page = open({});
  page.tap();
  expect(page.theme()).toBe("dark");
  expect(open({ kept: page.kept }).theme()).toBe("dark");
});

test("a browser that keeps nothing follows the device, and the button still works", () => {
  const error = vi.fn();
  addEventListener("error", error);
  const page = open({ blocked: true });
  expect(page.theme()).toBe("light");
  page.tap();
  expect(page.theme()).toBe("dark");
  removeEventListener("error", error);
  expect(error).not.toHaveBeenCalled();
});

test("the button says what it does, and is there only when theme.js runs", () => {
  const { container } = render(<SiteHeader />);
  const button = container.querySelector("[data-theme-switch]");
  expect(button?.textContent).toBe("Change to darkChange to light");
  expect(button?.className).toContain("hidden");
  expect(button?.className).toContain("in-[[data-play]]:inline-flex");
});
