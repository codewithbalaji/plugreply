import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { Menu } from "./Menu";

let isWaiting = false;
vi.mock("next/navigation", () => ({ usePathname: () => "/app/chats" }));
vi.mock("./Owner", () => ({ useOwner: () => ({ email: "priya@example.com", isWaiting }) }));
vi.mock("../lib/supabase", () => import("../test/fake-db"));

beforeEach(() => {
  localStorage.clear();
  isWaiting = false;
});
const button = (name: string) => screen.getByRole("button", { name });
const email = () => screen.queryByText("priya@example.com");

test("the menu closes and opens, keeps its names, and stays as the owner left it", () => {
  const { unmount } = render(<Menu />);
  expect(button("Close menu").getAttribute("aria-expanded")).toBe("true");
  fireEvent.click(button("Close menu"));
  expect(button("Open menu").getAttribute("aria-expanded")).toBe("false");
  expect(screen.getByRole("link", { name: "Chats" })).toBeDefined();
  unmount();
  render(<Menu />);
  fireEvent.click(button("Open menu"));
  expect(button("Close menu")).toBeDefined();
  expect(localStorage.getItem("menu")).toBe("open");
});

test("the profile button has the owner's first letter, and opens the email, the ways on and Sign out", () => {
  render(<Menu />);
  const profile = button("Your account");
  expect(profile.textContent).toBe("PYour account");
  expect(email()).toBeNull();
  fireEvent.click(profile);
  expect(profile.getAttribute("aria-expanded")).toBe("true");
  expect(email()).not.toBeNull();
  expect(button("Sign out everywhere")).toBeDefined();
  const box = document.getElementById(profile.getAttribute("aria-controls") ?? "");
  const links = [...(box?.querySelectorAll("a") ?? [])];
  expect(links.map((link) => link.getAttribute("href"))).toEqual([
    "/app/settings",
    "/app/plan",
    "/help",
  ]);
});

test("while an owner waits, the plan isn't in it: it isn't open yet", () => {
  isWaiting = true;
  render(<Menu />);
  fireEvent.click(button("Your account"));
  expect(screen.queryByRole("link", { name: "Plan and billing" })).toBeNull();
});

test("it closes with Escape, which goes back to its button, and after a tap beside it", () => {
  render(<Menu />);
  const profile = button("Your account");
  fireEvent.click(profile);
  fireEvent.click(email() as HTMLElement);
  expect(email()).not.toBeNull();
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(email()).toBeNull();
  expect(document.activeElement).toBe(profile);
  fireEvent.click(profile);
  fireEvent.click(document.body);
  expect(email()).toBeNull();
});
