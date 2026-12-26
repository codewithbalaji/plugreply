import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import Home from "./page";

test("greets the visitor", () => {
  render(<Home />);
  expect(
    screen.getByRole("heading", { name: "A chatbot that answers from your website" }),
  ).toBeDefined();
});

test("the prices are the ones we plan", () => {
  render(<Home />);
  const row = (name: string) => screen.getByRole("row", { name: new RegExp(`^${name}`) });
  expect(row("Free").textContent).toMatch(/₹0.*100.*50.*English/);
  expect(row("Starter").textContent).toMatch(/₹999.*2,000.*500.*visitor's language/);
  expect(row("Growth").textContent).toMatch(/₹2,499.*6,000.*2,000.*visitor's language/);
});

test("the example says that it is one, and nothing in it can be pressed", () => {
  render(<Home />);
  const [chat, form] = screen.getAllByRole("figure");
  expect(chat?.textContent).toContain("An example. The business is made up.");
  for (const figure of [chat, form]) {
    expect(figure?.querySelector("a, button, input, textarea, [tabindex]")).toBeNull();
  }
});

test("has a described logo for light and for dark", () => {
  render(<Home />);
  const [light, dark] = screen.getAllByAltText("BellReply");
  expect(light?.className).toContain("dark:hidden");
  expect(dark?.className).toContain("hidden dark:block");
});
