import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "What it knows · BellReply" };

export default function KnowsLayout({ children }: { children: ReactNode }) {
  return children;
}
