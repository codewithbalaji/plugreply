import { render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { env } from "../../env";
import Pricing, { metadata } from "./page";

test("compares the three plans line by line", () => {
  render(<Pricing />);
  const row = (name: string) =>
    screen.getByRole("row", { name: new RegExp(`^${name}`) }).textContent;
  expect(row("Messages a month")).toMatch(/100.*2,000.*6,000/);
  expect(row("Answers in 24 hours")).toMatch(/50.*150.*300/);
  expect(row("Your bot answers in")).toMatch(/English.*English, Hindi, Tamil/);
  expect(row("Chats are kept")).toMatch(/14 days.*90 days.*1 year/);
  expect(row("Emails about")).toMatch(/No.*Up to 5 a day.*Up to 5 a day/);
  expect(row("“Powered by")).toMatch(/Shown.*Not shown.*Not shown/);
});

afterEach(() => {
  env.NEXT_PUBLIC_CAN_BUY = "yes";
});

test("while plans can be bought, nothing says that they can't", () => {
  render(<Pricing />);
  expect(
    screen.queryByText(/aren't open yet|when paid plans open|^Not yet\. You start/),
  ).toBeNull();
  expect(screen.getByText(/choose a plan under Plan and billing/)).toBeDefined();
});

test("tells before the sign-up who has to wait", () => {
  render(<Pricing />);
  expect(screen.getByText(/clinics, schools, coaching centres/i)).toBeDefined();
});

test("says that nobody can buy yet, and has the prices for Google", () => {
  env.NEXT_PUBLIC_CAN_BUY = "no";
  render(<Pricing />);
  expect(screen.getByText(/Paid plans aren't open yet/)).toBeDefined();
  expect(metadata.description).toContain("₹0, ₹999 and ₹2,499 a month, GST included");
});
