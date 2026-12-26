import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Make it yours · BellReply" };

export default function SetupLookLayout({ children }: { children: ReactNode }) {
  return children;
}
