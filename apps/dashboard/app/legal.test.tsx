import { readFileSync } from "node:fs";
import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import Privacy from "./privacy/page";
import Terms from "./terms/page";

const words = () => (document.body.textContent ?? "").replace(/\s+/g, " ");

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
  expect(words()).toContain("run by Balaji D, one person in Chennai, Tamil Nadu, India");
  expect(words()).toContain("He answers within 30 days");
});

test("nothing on the pages is left open", () => {
  for (const file of ["./privacy/page.tsx", "./terms/page.tsx", "../components/LegalPage.tsx"]) {
    expect(readFileSync(`${import.meta.dirname}/${file}`, "utf8")).not.toMatch(/LEGAL-GAP|TODO/);
  }
});

test("the privacy page names how long we keep things, who reads them and who helps us", () => {
  render(<Privacy />);
  const text = words();
  for (const part of [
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
    "small notes for our screens", // LeftOut.tsx and plan/change.tsx keep them in the browser
    "for up to a year at Cloudflare and in your visitors' browsers", // logoHeaders in the chat worker
    // What the law wants people to know: docs/legal-sources.md.
    "in Mumbai, India",
    "your data can leave India",
    "others can download the locked file",
    "The chat is meant for adults. But it doesn't ask how old you are",
    "to see what is kept about you, to correct it, or to delete it",
    "take back your yes",
    "we do it by hand within 30 days",
    "at the latest 72 hours after we notice",
    "Data Protection Board",
  ]) {
    expect(text).toContain(part);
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

test("the terms say what owners must do, what we answer for, and which law and courts count", () => {
  render(<Terms />);
  const text = words();
  for (const part of [
    "An AI writes the answers, and it can be wrong",
    "You need the right to use them",
    "Tell your visitors about the chat",
    "only if you said yes in writing",
    "don't put the chat on a website for people under 18",
    "at the latest 72 hours after we notice",
    "we pay at most ₹5,000",
    "nowhere where the law doesn't allow them",
    "The law of India counts",
    "the courts in Chennai decide",
    "another court or office, you still can",
  ]) {
    expect(text).toContain(part);
  }
});
