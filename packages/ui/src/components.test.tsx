import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { Button } from "./button";
import { EmptyState } from "./empty-state";
import { TextInput } from "./text-input";

test("a button can be pressed, and never sends a form by accident", () => {
  const press = vi.fn();
  render(<Button onClick={press}>Add website</Button>);
  const button = screen.getByRole("button", { name: "Add website" });
  fireEvent.click(button);
  expect(press).toHaveBeenCalledOnce();
  expect(button.getAttribute("type")).toBe("button");
});

test("a field is found by its label and explains itself", () => {
  render(<TextInput label="Your email" hint="We send a link here." />);
  const field = screen.getByRole("textbox", {
    name: "Your email",
    description: "We send a link here.",
  });
  expect(field.getAttribute("aria-invalid")).toBeNull();
});

test("an error replaces the hint and is read out", () => {
  render(<TextInput label="Your email" hint="We send a link here." error="Enter an email." />);
  expect(screen.getByRole("alert").textContent).toBe("Enter an email.");
  const field = screen.getByRole("textbox", { name: "Your email", description: "Enter an email." });
  expect(field.getAttribute("aria-invalid")).toBe("true");
});

test("an empty state says what will appear and what to do next", () => {
  render(
    <EmptyState icon={null} title="No chats yet" action={<Button>Add to website</Button>}>
      They show up here.
    </EmptyState>,
  );
  expect(screen.getByRole("heading", { name: "No chats yet" })).toBeDefined();
  expect(screen.getByRole("button", { name: "Add to website" })).toBeDefined();
});
