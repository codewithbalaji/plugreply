import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import Privacy from "./privacy/page";
import Terms from "./terms/page";

test.each([
  ["Privacy", <Privacy key="p" />],
  ["Terms", <Terms key="t" />],
])("%s is for the beta, leads to the other page and says how to reach us", (title, page) => {
  render(page);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(title);
  expect(screen.getByText("This page is for our beta.")).toBeDefined();
  const both = within(screen.getByRole("navigation")).getAllByRole("link");
  expect(both.map((link) => link.getAttribute("href"))).toEqual(["/privacy", "/terms"]);
  expect(screen.getByRole("link", { current: "page" }).textContent).toBe(title);
  expect(screen.getByRole("link", { name: /@/ }).getAttribute("href")).toMatch(/^mailto:/);
  // The notes for us and for a lawyer stay in the code.
  expect(document.body.textContent).not.toMatch(/LEGAL-GAP|TODO/);
});

test("the privacy page names how long we keep things, who reads them and who helps us", () => {
  render(<Privacy />);
  const text = (document.body.textContent ?? "").replace(/\s+/g, " ");
  for (const words of [
    "14, 90 or 365 days after the last message",
    "14 days on Free, 90 on Starter, 365 on Growth",
    "30 more days",
    "locked backups for up to 14 more days",
    "The AI runs at a company called Cloudflare",
    "We read chats during the beta",
    "If you type your phone number",
    "until the business deletes them",
    // What the code also keeps or sends, and is easily forgotten here.
    "the number and time of your last chat", // apps/widget/window/memory.ts
    "your customer number at Dodo Payments", // billing_accounts
    "only if an owner opens the page to pay for a plan", // api/billing/checkout, before anything is paid
    "the file can stay until you try again or remove it", // fail_pdf
    "What you ask when you try your bot yourself", // conversations.is_preview
  ]) {
    expect(text).toContain(words);
  }
  for (const company of [
    "Cloudflare",
    "Supabase",
    "Resend",
    "GitHub",
    "Google",
    "Dodo",
    "WhatsApp",
  ])
    expect(screen.getAllByText(new RegExp(company)).length).toBeGreaterThan(0);
});
