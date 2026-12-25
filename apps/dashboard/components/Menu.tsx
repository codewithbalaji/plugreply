"use client";

import { Bot, House, MessageCircle, Settings, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const places = [
  { href: "/app", name: "Home", Icon: House },
  { href: "/app/chats", name: "Chats", Icon: MessageCircle },
  { href: "/app/leads", name: "Enquiries", Icon: Users },
  { href: "/app/bot", name: "Your bot", Icon: Bot },
  { href: "/app/settings", name: "Settings", Icon: Settings },
];

/** Screens inside a place count too, except for Home, which is the start of every address. */
const isHere = (href: string, here: string) =>
  here === href ||
  (href !== "/app" && here.startsWith(`${href}/`)) ||
  (href === "/app/settings" && here === "/app/plan"); // the way there is in Settings

/** On the left on a computer, a bar at the bottom on a phone. */
export function Menu() {
  const here = usePathname();
  return (
    <nav
      aria-label="Main"
      className="sticky bottom-0 grid grid-cols-5 border-t border-border bg-surface lg:static lg:flex lg:flex-col lg:gap-1 lg:border-0"
    >
      {places.map(({ href, name, Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={isHere(href, here) ? "page" : undefined}
          className="flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-md text-caption text-ink-muted outline-none focus-visible:shadow-focus aria-[current]:text-action-text lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-body lg:text-ink lg:hover:bg-surface-sunken lg:aria-[current]:bg-brand-tint lg:aria-[current]:text-brand-tint-ink"
        >
          <Icon size={20} aria-hidden />
          {name}
        </Link>
      ))}
    </nav>
  );
}
