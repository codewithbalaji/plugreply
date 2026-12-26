import { firstLetters } from "@bellreply/shared/letters";
import { UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useOwner } from "./Owner";
import { SignOut } from "./SignOut";

/**
 * The round button with the owner's first letter, and what opens with it. At the top right on a phone, at the end of
 * the menu on a computer (Menu.tsx). It closes with Escape, after a tap on a link or beside it, and when the Tab key
 * leaves it.
 */
export function Profile() {
  const { email, isWaiting } = useOwner();
  const [isOpen, setIsOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!isOpen) return;
    const close = () => setIsOpen(false);
    const onLeave = ({ target }: Event) => {
      if (!box.current?.contains(target as Node)) close();
    };
    const onKey = ({ key }: KeyboardEvent) => {
      if (key !== "Escape") return;
      close();
      button.current?.focus();
    };
    document.addEventListener("click", onLeave);
    document.addEventListener("focusin", onLeave);
    document.addEventListener("keydown", onKey);
    window.addEventListener("blur", close); // a tap into the chat window, which is a page of its own
    return () => {
      document.removeEventListener("click", onLeave);
      document.removeEventListener("focusin", onLeave);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", close);
    };
  }, [isOpen]);

  const links = [
    { href: "/app/settings", name: "Settings" },
    ...(isWaiting ? [] : [{ href: "/app/plan", name: "Plan and billing" }]), // not open yet
    { href: "/help", name: "Help" },
  ];
  return (
    <div ref={box} className="absolute top-2 right-4 z-20 lg:relative lg:top-auto lg:right-auto">
      <button
        ref={button}
        type="button"
        aria-expanded={isOpen}
        aria-controls={isOpen ? id : undefined}
        onClick={() => setIsOpen(!isOpen)}
        className="flex min-h-12 items-center gap-3 rounded-full outline-none focus-visible:shadow-focus lg:w-full lg:hover:bg-surface-sunken"
      >
        <span
          aria-hidden
          className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-tint font-heading text-h3 text-brand-tint-ink"
        >
          {firstLetters(email) || <UserRound size={20} />}
        </span>
        <span className="max-lg:sr-only lg:group-data-[menu=closed]/menu:sr-only">
          Your account
        </span>
      </button>
      {isOpen && (
        <div
          id={id}
          className="absolute top-full right-0 mt-2 flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-lg lg:top-auto lg:right-auto lg:bottom-full lg:left-0 lg:mt-0 lg:mb-2"
        >
          <div>
            <p className="text-small text-ink-muted">You're signed in as</p>
            <p className="font-semibold wrap-anywhere">{email}</p>
          </div>
          <ul className="-mx-2 border-y border-border py-2">
            {links.map(({ href, name }) => (
              <li key={href}>
                <Link
                  href={href}
                  onClick={() => setIsOpen(false)}
                  className="flex min-h-12 items-center rounded-md px-2 font-semibold outline-none hover:bg-surface-sunken focus-visible:shadow-focus"
                >
                  {name}
                </Link>
              </li>
            ))}
          </ul>
          <SignOut />
        </div>
      )}
    </div>
  );
}
