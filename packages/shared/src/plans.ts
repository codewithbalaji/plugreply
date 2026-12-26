import type { PlanId } from "./schemas/plan";

/**
 * The plans for pages that are made at the deploy, without the database: the first page and the prices. Everywhere else they come from
 * the table `plans`. plans.test.ts compares the two.
 */
export const planFacts: {
  id: PlanId;
  name: string;
  /** Rupees a month, with GST. */
  price: number;
  messages: number;
  /** AI answers in 24 hours, also those that don't count for the month. */
  aDay: number;
  pages: number;
  pdfs: number;
  /** Answers that the owner types. */
  answers: number;
  /** So many days a chat is kept. */
  days: number;
  /** Only in English. The others answer in the visitor's language. */
  onlyEnglish: boolean;
  /** An email when a visitor leaves a number or an email: at most limits.leadEmails a day. */
  emails: boolean;
  poweredBy: boolean;
}[] = [
  {
    id: "free",
    name: "Free",
    price: 0,
    messages: 100,
    aDay: 50,
    pages: 50,
    pdfs: 2,
    answers: 50,
    days: 14,
    onlyEnglish: true,
    emails: false,
    poweredBy: true,
  },
  {
    id: "starter",
    name: "Starter",
    price: 999,
    messages: 2000,
    aDay: 150,
    pages: 500,
    pdfs: 20,
    answers: 500,
    days: 90,
    onlyEnglish: false,
    emails: true,
    poweredBy: false,
  },
  {
    id: "growth",
    name: "Growth",
    price: 2499,
    messages: 6000,
    aDay: 300,
    pages: 2000,
    pdfs: 100,
    answers: 2000,
    days: 365,
    onlyEnglish: false,
    emails: true,
    poweredBy: false,
  },
];
