import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Look · BellReply" };

export default function LookLayout({ children }: { children: ReactNode }) {
  return children;
}
