import { render, screen, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { env } from "../env";
import Home from "./page";

test("greets the visitor", () => {
  render(<Home />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
    "Turn website visitors into customers",
  );
});

afterEach(() => {
  env.NEXT_PUBLIC_CAN_BUY = "yes";
});

test("says what Free and Starter cost, and only while nobody can buy that it is so", () => {
  const { unmount } = render(<Home />);
  expect(screen.queryByText(/aren't open yet/)).toBeNull();
  unmount();
  env.NEXT_PUBLIC_CAN_BUY = "no";
  render(<Home />);
  const prices = screen
    .getByRole("heading", { name: "The best value for money" })
    .closest("section");
  expect(prices?.textContent).toMatch(/₹0 a month100 messages a month, 50 pages/);
  expect(prices?.textContent).toMatch(/₹999 a month2,000 messages a month instead of 100/);
  expect(prices?.textContent).toContain("Paid plans aren't open yet");
  const link = within(prices as HTMLElement).getByRole("link", { name: /all plans/ });
  expect(link.getAttribute("href")).toBe("/pricing");
});

test("the examples say that they are, and nothing in them can be pressed", () => {
  render(<Home />);
  const chat = screen.getByRole("figure");
  expect(chat.textContent).toContain("An example. The business is made up.");
  expect(screen.getByText("Examples. The businesses are made up.")).toBeDefined();
  const part = screen.getByRole("heading", { name: /^It speaks/ }).closest("section");
  for (const example of [chat, part]) {
    expect(example?.querySelector("a, button, input, textarea, [tabindex]")).toBeNull();
  }
});

test("tells before the sign-up who has to wait", () => {
  render(<Home />);
  expect(screen.getByText(/clinics, schools, coaching centres/i)).toBeDefined();
});

test("says that it works in every country, and in which money the prices are", () => {
  render(<Home />);
  const question = screen.getByRole("heading", { name: "Can I use it outside India?" });
  expect(question.closest("details")?.textContent).toMatch(
    /Yes, with websites and phone numbers of every country\..*Prices are in rupees for now\./,
  );
});

test("the headline never waits for an animation", () => {
  render(<Home />);
  expect(screen.getByRole("heading", { level: 1 }).closest(".reveal, .chat-in")).toBeNull();
});

test("has a described logo for light and for dark", () => {
  render(<Home />);
  const [light, dark] = screen.getAllByAltText("BellReply");
  expect(light?.className).toContain("dark:hidden");
  expect(dark?.className).toContain("hidden dark:block");
});
