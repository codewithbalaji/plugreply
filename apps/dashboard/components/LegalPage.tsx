import { Card } from "@bellreply/ui/card";
import Link from "next/link";
import type { ReactNode } from "react";
import { ContactLink } from "./ContactLink";
import { LegalLinks } from "./LegalLinks";
import { SiteHeader } from "./SiteHeader";

/** Change it with every change of the words on these pages. */
const changed = "28 December 2026";

const pages = [
  { href: "/privacy", name: "Privacy" },
  { href: "/terms", name: "Terms" },
];
const link =
  "inline-flex min-h-12 items-center rounded-md font-semibold text-action-text underline outline-none focus-visible:shadow-focus";

/**
 * Privacy and Terms: pages to read, open to everybody. 26 Dec 2026: no lawyer has read them, and Balaji knows that.
 * What the law says, and what we aren't sure of: docs/legal-sources.md.
 */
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
    <>
      <SiteHeader />
      <main className="mx-auto flex max-w-2xl flex-col gap-6 p-4 py-8">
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
          When something changes, we change this page. <b>Last change:</b> {changed}.
        </p>
        {children}
        <Card className="flex flex-col gap-4">
          <h2 className="font-heading text-h2">Who we are, and how to reach us</h2>
          <p>
            BellReply is run by <b>Balaji D</b>, one person in Chennai, Tamil Nadu, India. There is
            no company behind it.
          </p>
          <p>
            Do you have a question or a complaint, also about your data? Write to us. You get an
            answer within 30 days:
          </p>
          <p>
            <ContactLink />
          </p>
        </Card>
      </main>
      <footer className="pb-8">
        <LegalLinks />
      </footer>
    </>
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
