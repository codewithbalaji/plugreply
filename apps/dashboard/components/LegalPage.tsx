import { Card } from "@plugreply/ui/card";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "./Logo";

// LEGAL-GAP: is this mailbox read by a person? Until now we only send from it. /bot shows it too.
const email = "hello@plugreply.bkads.in";
/** Change it with every change of the words on these pages. */
const changed = "25 December 2026";

const pages = [
  { href: "/privacy", name: "Privacy" },
  { href: "/terms", name: "Terms" },
];
const link =
  "inline-flex min-h-12 items-center rounded-md font-semibold text-action-text underline outline-none focus-visible:shadow-focus";

/** Privacy and Terms: pages to read, open to everybody. A lawyer has to read them (search for LEGAL-GAP). */
export function LegalPage({
  title,
  intro,
  children,
}: {
  title: "Privacy" | "Terms";
  intro: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 p-4 py-8">
      <Link
        href="/"
        className="flex min-h-12 items-center self-start rounded-md outline-none focus-visible:shadow-focus"
      >
        <Logo />
      </Link>
      <nav aria-label="Privacy and terms" className="flex gap-6">
        {pages.map(({ href, name }) => (
          <Link
            key={href}
            href={href}
            aria-current={name === title ? "page" : undefined}
            className={`${link} aria-[current=page]:text-ink aria-[current=page]:no-underline`}
          >
            {name}
          </Link>
        ))}
      </nav>
      <h1 className="font-heading text-h1">{title}</h1>
      <p>{intro}</p>
      <p>
        <b>This page is for our beta.</b> PlugReply is still a test with a few businesses. When
        something changes, we change this page. Last change: {changed}.
      </p>
      {children}
      <Card className="flex flex-col gap-4">
        <h2 className="font-heading text-h2">Write to us</h2>
        {/* LEGAL-GAP: the legal name and postal address of whoever runs PlugReply, and the person for complaints. */}
        <p>Do you have a question, or is something wrong here? Write to PlugReply:</p>
        <p>
          <a href={`mailto:${email}`} className={link}>
            {email}
          </a>
        </p>
      </Card>
    </main>
  );
}

/** One card with a big heading. */
export function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="font-heading text-h2">{title}</h2>
      {children}
    </Card>
  );
}

export const Heading = ({ children }: { children: ReactNode }) => (
  <h3 className="font-heading text-h3">{children}</h3>
);

export const List = ({ children }: { children: ReactNode }) => (
  <ul className="flex list-disc flex-col gap-2 pl-5">{children}</ul>
);
