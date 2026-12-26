import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Add it to your website · BellReply" };

export default function SetupInstallLayout({ children }: { children: ReactNode }) {
  return children;
}
