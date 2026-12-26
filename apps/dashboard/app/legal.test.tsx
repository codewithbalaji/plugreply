import { readFileSync } from "node:fs";
import { planFacts } from "@bellreply/shared/plans";
import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import Privacy from "./privacy/page";
import Terms from "./terms/page";

const words = () => (document.body.textContent ?? "").replace(/\s+/g, " ");

test.each([
  ["Privacy", <Privacy key="p" />],
  ["Terms", <Terms key="t" />],
])("%s has no word of a test, leads to the other page and says how to reach us", (title, page) => {
  render(page);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(title);
  expect(words()).toContain("When something changes, we change this page. Last change: ");
  expect(words()).not.toMatch(/\bbeta\b|free test|is (still )?a test/i);
  const both = within(screen.getByRole("navigation", { name: "Privacy and terms" })).getAllByRole(
    "link",
  );
  expect(both.map((link) => link.getAttribute("href"))).toEqual(["/privacy", "/terms"]);
  expect(screen.getByRole("link", { current: "page" }).textContent).toBe(title);
  expect(screen.getByRole("link", { name: /@/ }).getAttribute("href")).toMatch(/^mailto:/);
  expect(words()).toContain("run by Balaji D, one person in Chennai, Tamil Nadu, India");
  expect(words()).toContain("Write to us. You get an answer within 30 days");
});

test("nothing on the pages is left open", () => {
  for (const file of ["./privacy/page.tsx", "./terms/page.tsx", "../components/LegalPage.tsx"]) {
    expect(readFileSync(`${import.meta.dirname}/${file}`, "utf8")).not.toMatch(/LEGAL-GAP|TODO/);
  }
});

test("the privacy page names how long we keep things, who reads them and who helps us", () => {
  render(<Privacy />);
  const text = words();
  const [free, starter, growth] = planFacts.map(({ days }) => days);
  for (const part of [
    `${free}, ${starter} or ${growth} days after the last message`,
    `${free} days on Free, ${starter} on Starter, ${growth} on Growth`,
    "30 more days",
    "locked backups for up to 14 more days",
    "The AI runs at a company called Cloudflare",
    "We only read the chats of businesses that agreed to it in writing",
    "If you type your phone number",
    "until the business deletes them",
    // What the code also keeps or sends, and is easily forgotten here.
    "the number and time of your last chat", // apps/widget/window/memory.ts
    "only a scrambled form of it, at Supabase and in our locked backups", // auth.users
    "your website, the kind of your business, and how you heard of us", // welcome_answers
    "with its words and the time", // owner_yeses
    "your WhatsApp number, if you gave it to us for news", // welcome_answers.whatsapp
    "to decide when you can start, to fill in your setup", // waiting_list and WebsiteForm
    "We send you news and offers only if you said yes. You can stop them in Settings", // set_yes
    "If you never open the link in our first email: 7 days", // end_expired_plans
    "While you wait for your place: 90 days at most",
    "Your WhatsApp number for news: until you take your yes back", // set_yes deletes it
    "your customer number at Dodo Payments", // billing_accounts
    "only if an owner opens the page to pay for a plan", // api/billing/checkout, before anything is paid
    "the file can stay until you try again or remove it", // fail_pdf
    "What you ask when you try your bot yourself", // conversations.is_preview
    "If you close a chat that opened by itself", // closedMark in apps/widget/loader/main.ts
    "our mailbox is at Google", // the GitHub variable CONTACT_EMAIL
    "small notes for our screens", // LeftOut.tsx and plan/change.tsx keep them in the browser
    "for up to a year at Cloudflare and in your visitors' browsers", // logoHeaders in the chat worker
    // What the law wants people to know: docs/legal-sources.md.
    "in Mumbai, India",
    "your data can leave India",
    "If you are in another country, your data goes to India",
    "The chat is meant for adults. But it doesn't ask how old you are",
    "to see what is kept about you, to correct it, or to delete it",
    "take back your yes to being contacted",
    "take back your yes to news in Settings",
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
    "Have I Been Pwned", // lib/password.ts
  ])
    expect(screen.getAllByText(new RegExp(company)).length).toBeGreaterThan(0);
});

test("the terms say what owners must do, what we answer for, and which law and courts count", () => {
  render(<Terms />);
  const text = words();
  for (const part of [
    "An AI writes the answers, and it can be wrong",
    "You agree to these rules when you tick the box on the welcome page",
    "We save the day and the version",
    "We let businesses in one after the other, and we can say no",
    "Keep your email and your password safe",
    "You need the right to use them",
    "Tell your visitors about the chat",
    "only if you said yes in writing",
    "don't put the chat on a website for people under 18",
    "at the latest 72 hours after we notice",
    "a mistake that costs your business money? Tell us.",
    "We don't pay for sales or profit that you missed",
    "nowhere where the law doesn't allow it",
    "picture files aren't in the backup", // backup.sh saves tables only
    "Indian law applies to these rules",
    "the courts in Chennai decide",
    "another court or office, you still can",
  ]) {
    expect(text).toContain(part);
  }
  expect(text).not.toContain("When you use BellReply with an account"); // agreeing is a tick now
  expect(text).not.toMatch(/₹|we pay at most/); // no amount: docs/decisions, 26 Dec 2026
});
