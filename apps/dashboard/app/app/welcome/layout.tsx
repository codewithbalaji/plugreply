import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Welcome · BellReply" };

export default function WelcomeLayout({ children }: { children: ReactNode }) {
  return children;
}
