"use client";

import { buttonClass } from "@bellreply/ui/button";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** The way back to the list, on each screen of "Your bot" but the list itself. */
export default function BotLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {usePathname() !== "/app/bot" && (
        <Link
          href="/app/bot"
          className={`${buttonClass({ variant: "ghost" })} -mb-3 -ml-3 self-start px-3`}
        >
          <ArrowLeft size={20} aria-hidden />
          Your bot
        </Link>
      )}
      {children}
    </>
  );
}
