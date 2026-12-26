import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Try your bot · BellReply" };

export default function TryLayout({ children }: { children: ReactNode }) {
  return children;
}
