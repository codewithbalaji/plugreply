import Link from "next/link";
import { AccountButton, afterButton, section, wide } from "./AccountButton";
import { ContactLink } from "./ContactLink";
import { LegalLinks } from "./LegalLinks";

/** At the end of the pages for people who don't have an account yet: the button once more, and how to reach us. */
export const SiteFooter = () => (
  <footer className="bg-surface-sunken pt-16 pb-8 lg:pt-24">
    <div className={wide}>
      <div className="flex flex-col items-start gap-6 lg:flex-row lg:items-center lg:justify-between">
        <h2 className={section}>Let your website answer the next question</h2>
        <AccountButton />
      </div>
      <p className="mt-4 max-w-prose text-body-lg">
        {afterButton} Not yet for clinics, schools, coaching centres and Shopify websites.
      </p>
      <p className="mt-2">
        Questions first? Write to <ContactLink />
      </p>
      <div className="mt-12 flex flex-col gap-2 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-small text-ink-muted">
          BellReply is run by one person in Chennai, India.
        </p>
        <div className="-ml-2 flex flex-wrap items-center text-small text-ink-muted sm:-mr-2">
          <Link
            href="/pricing"
            prefetch={false}
            className="inline-flex min-h-12 items-center rounded-md px-2 underline outline-none focus-visible:shadow-focus"
          >
            Prices
          </Link>
          <LegalLinks />
        </div>
      </div>
    </div>
  </footer>
);
