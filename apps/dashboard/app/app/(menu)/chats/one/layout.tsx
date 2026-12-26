import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Chat · BellReply" };

export default function OneChatLayout({ children }: { children: ReactNode }) {
  return children;
}
