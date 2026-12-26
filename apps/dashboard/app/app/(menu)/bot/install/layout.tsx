import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Add to your website · BellReply" };

export default function InstallLayout({ children }: { children: ReactNode }) {
  return children;
}
