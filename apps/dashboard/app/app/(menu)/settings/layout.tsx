import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Settings · BellReply" };

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return children;
}
