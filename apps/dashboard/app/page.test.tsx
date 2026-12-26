import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import Home from "./page";

test("greets the visitor", () => {
  render(<Home />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
    "A website chatbot that answers while you're busy",
  );
});

test("says what Free and Starter cost, and that nobody can buy yet", () => {
  render(<Home />);
  const prices = screen.getByRole("heading", { name: /^Start at ₹0/ }).closest("section");
  expect(prices?.textContent).toMatch(/₹0 a month100 messages a month, 50 pages/);
  expect(prices?.textContent).toMatch(/₹999 a month2,000 messages a month instead of 100/);
  expect(prices?.textContent).toContain("Paid plans aren't open yet");
  const link = within(prices as HTMLElement).getByRole("link", { name: /all plans/ });
  expect(link.getAttribute("href")).toBe("/pricing");
});

test("the examples say that they are, and nothing in them can be pressed", () => {
  render(<Home />);
  const [chat, form] = screen.getAllByRole("figure");
  expect(chat?.textContent).toContain("An example. The business is made up.");
  expect(form?.textContent).toContain("An example. The hotel is made up.");
  expect(screen.getByText("Examples. The businesses are made up.")).toBeDefined();
  for (const figure of [chat, form]) {
    expect(figure?.querySelector("a, button, input, textarea, [tabindex]")).toBeNull();
  }
});

test("tells before the sign-up who has to wait", () => {
  render(<Home />);
  expect(screen.getAllByText(/clinics, schools, coaching centres/i)).toHaveLength(2);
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
