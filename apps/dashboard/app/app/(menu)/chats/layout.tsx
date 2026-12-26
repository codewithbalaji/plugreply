import type { Metadata } from "next";
import type { ReactNode } from "react";
import { KeepList } from "./kept";

export const metadata: Metadata = { title: "Chats · BellReply" };

export default function ChatsLayout({ children }: { children: ReactNode }) {
  return <KeepList>{children}</KeepList>;
}
