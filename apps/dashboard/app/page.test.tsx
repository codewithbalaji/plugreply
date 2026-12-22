import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import Home from "./page";

test("greets the visitor", () => {
  render(<Home />);
  expect(screen.getByRole("heading", { name: "A chatbot for your website" })).toBeDefined();
});

test("has a described logo for light and for dark", () => {
  render(<Home />);
  const [light, dark] = screen.getAllByAltText("PlugReply");
  expect(light?.className).toContain("dark:hidden");
  expect(dark?.className).toContain("hidden dark:block");
});
