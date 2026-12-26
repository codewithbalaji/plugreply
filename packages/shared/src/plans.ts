import type { PlanId } from "./schemas/plan";

/**
 * The plans for pages that are made at the deploy, without the database: the first page. Everywhere else they come from
 * the table `plans`. plans.test.ts compares the two.
 */
export const planFacts: {
  id: PlanId;
  name: string;
  /** Rupees a month, with GST. */
  price: number;
  messages: number;
  pages: number;
  /** Only in English. The others answer in the visitor's language. */
  onlyEnglish: boolean;
}[] = [
  { id: "free", name: "Free", price: 0, messages: 100, pages: 50, onlyEnglish: true },
  { id: "starter", name: "Starter", price: 999, messages: 2000, pages: 500, onlyEnglish: false },
  { id: "growth", name: "Growth", price: 2499, messages: 6000, pages: 2000, onlyEnglish: false },
];
