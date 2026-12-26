"use client";

import {
  Bot,
  House,
  MessageCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Users,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useState } from "react";
import icon from "../../../design/logo/bellreply-icon-small.svg";
import { Logo } from "./Logo";
import { Profile } from "./Profile";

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

/** What the owner chose on this computer. A browser that keeps nothing starts with the menu open. */
function wasClosed() {
  try {
    return localStorage.getItem("menu") === "closed";
  } catch {
    return false;
  }
}

/** Only on a computer: a phone always shows the words, also when the menu was closed on a wide screen. */
const rowClass =
  "lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-body lg:text-ink lg:hover:bg-surface-sunken lg:group-data-[menu=closed]/menu:justify-center lg:group-data-[menu=closed]/menu:px-0";
const wordsClass = "lg:group-data-[menu=closed]/menu:sr-only";

/**
 * On a computer all of it stands on the left, and closes to a row of icons. On a phone the parts stand apart: the logo
 * and the profile button on top of the page, and the places in a bar at the bottom.
 */
export function Menu() {
  const here = usePathname();
  const id = useId();
  const [isClosed, setIsClosed] = useState(wasClosed);

  function toggle() {
    setIsClosed(!isClosed);
    try {
      localStorage.setItem("menu", isClosed ? "open" : "closed");
    } catch {
      // Then it lasts until the page is loaded again.
    }
  }
  const Toggle = isClosed ? PanelLeftOpen : PanelLeftClose;
  const toggleName = isClosed ? "Open menu" : "Close menu";

  return (
    <div
      data-menu={isClosed ? "closed" : "open"}
      className="group/menu contents lg:sticky lg:top-0 lg:z-20 lg:flex lg:h-dvh lg:w-62 lg:shrink-0 lg:flex-col lg:gap-4 lg:border-r lg:border-border lg:bg-surface lg:px-3.5 lg:py-5 lg:data-[menu=closed]:w-20"
    >
      <div className="order-first flex min-h-16 items-center px-4 lg:order-none lg:min-h-0 lg:px-3 lg:group-data-[menu=closed]/menu:justify-center lg:group-data-[menu=closed]/menu:px-0">
        <div className="lg:group-data-[menu=closed]/menu:hidden">
          <Logo height={30} />
        </div>
        <Image
          src={icon}
          alt="BellReply"
          width={30}
          height={30}
          unoptimized
          className="hidden lg:group-data-[menu=closed]/menu:block"
        />
      </div>
      <nav
        id={id}
        aria-label="Main"
        className="sticky bottom-0 grid grid-cols-5 border-t border-border bg-surface lg:static lg:-m-1 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-1 lg:overflow-y-auto lg:border-0 lg:p-1"
      >
        {places.map(({ href, name, Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={isHere(href, here) ? "page" : undefined}
            title={isClosed ? name : undefined}
            className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-md text-caption text-ink-muted outline-none focus-visible:shadow-focus aria-[current]:text-action-text lg:shrink-0 lg:aria-[current]:bg-brand-tint lg:aria-[current]:text-brand-tint-ink ${rowClass}`}
          >
            <Icon size={20} aria-hidden className="shrink-0" />
            <span className={wordsClass}>{name}</span>
          </Link>
        ))}
      </nav>
      <button
        type="button"
        aria-expanded={!isClosed}
        aria-controls={id}
        title={isClosed ? toggleName : undefined}
        onClick={toggle}
        className={`hidden items-center rounded-md outline-none focus-visible:shadow-focus lg:flex ${rowClass}`}
      >
        <Toggle size={20} aria-hidden className="shrink-0" />
        <span className={wordsClass}>{toggleName}</span>
      </button>
      <Profile />
    </div>
  );
}
