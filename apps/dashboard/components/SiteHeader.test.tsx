import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { SiteHeader } from "./SiteHeader";

// No page opens here: only what the bar itself does counts.
const stay = (event: Event) => event.preventDefault();
beforeEach(() => window.addEventListener("click", stay, true));
afterEach(() => window.removeEventListener("click", stay, true));

const show = (here?: "/pricing" | "/help") => {
  const { container } = render(<SiteHeader here={here} />);
  const menu = container.querySelector("details") as HTMLDetailsElement;
  const links = [...container.querySelectorAll("a")];
  return {
    menu,
    inBar: links.filter((link) => !menu.contains(link)),
    inMenu: links.filter((link) => menu.contains(link)),
  };
};
const hrefs = (links: Element[]) => links.map((link) => link.getAttribute("href"));

test("the bar and the menu lead to the same places", () => {
  const { inBar, inMenu, menu } = show();
  const places = ["/#how", "/#why", "/pricing", "/help", "/signin", "/signup"];
  expect(hrefs(inBar)).toEqual(["/", ...places]); // the logo first
  expect(hrefs(inMenu)).toEqual(places);
  expect(menu.open).toBe(false);
  expect(menu.querySelector("summary")?.textContent).toBe("Menu");
});

test("only the page that is open is marked, in the bar and in the menu", () => {
  const { inBar, inMenu } = show("/help");
  const marked = [...inBar, ...inMenu].filter((link) => link.getAttribute("aria-current"));
  expect(hrefs(marked)).toEqual(["/help", "/help"]);
});

test("the menu closes after a tap on a link or beside it, and when the Tab key leaves it", () => {
  const { inBar, inMenu, menu } = show();
  const leave = [
    () => fireEvent.click(inMenu[0] as Element),
    () => fireEvent.click(document.body),
    () => fireEvent.focusIn(inBar[0] as Element),
  ];
  for (const go of leave) {
    menu.open = true;
    fireEvent.focusIn(inMenu[1] as Element);
    expect(menu.open).toBe(true);
    go();
    expect(menu.open).toBe(false);
  }
});

test("Escape closes the menu and goes back to its button, and does nothing when it is closed", () => {
  const { menu } = show();
  const button = menu.querySelector("summary");
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(document.activeElement).not.toBe(button);
  menu.open = true;
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(menu.open).toBe(false);
  expect(document.activeElement).toBe(button);
});
