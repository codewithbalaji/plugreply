import type { Metadata } from "next";
import { type ReactNode, Suspense } from "react";
import { KeepList } from "./kept";

export const metadata: Metadata = { title: "Chats · BellReply" };

export default function ChatsLayout({ children }: { children: ReactNode }) {
  // The address is only known in the browser, and the page is made before.
  return (
    <Suspense>
      <KeepList>{children}</KeepList>
    </Suspense>
  );
}
