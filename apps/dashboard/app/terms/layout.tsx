import type { ReactNode } from "react";
import { pageMetadata } from "../../lib/site-pages";

// Not in page.tsx: a change there counts as new Terms, which every owner must accept again (yes-words.test.ts).
export const metadata = pageMetadata(
  "/terms",
  "Terms · BellReply",
  "The rules for using BellReply, for businesses with an account and for people who chat on a website.",
);

export default function TermsLayout({ children }: { children: ReactNode }) {
  return children;
}
