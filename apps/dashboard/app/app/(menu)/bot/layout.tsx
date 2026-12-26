import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Back } from "./Back";

export const metadata: Metadata = { title: "Your bot · BellReply" };

export default function BotLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Back />
      {children}
    </>
  );
}
