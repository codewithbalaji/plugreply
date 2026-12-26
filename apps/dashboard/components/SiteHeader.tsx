import Link from "next/link";
import { wide } from "./AccountButton";
import { Logo } from "./Logo";
import { ThemeSwitch } from "./ThemeSwitch";

const linkClass =
  "inline-flex min-h-12 items-center rounded-md px-2 font-semibold whitespace-nowrap text-action-text outline-none hover:underline focus-visible:shadow-focus sm:px-3";

/** On top of the pages for people who don't have an account yet. */
export const SiteHeader = () => (
  <header className={`${wide} flex min-h-18 items-center justify-between gap-2`}>
    <Link
      href="/"
      prefetch={false}
      className="inline-flex min-h-12 min-w-0 items-center rounded-md outline-none focus-visible:shadow-focus"
    >
      <Logo height={32} />
    </Link>
    <nav aria-label="Main" className="-mr-2 flex sm:-mr-3">
      <Link href="/pricing" prefetch={false} className={linkClass}>
        Prices
      </Link>
      {/* At the bottom of the page too: three links don't fit next to the logo on a phone. */}
      <Link href="/help" prefetch={false} className={`${linkClass} max-sm:hidden`}>
        Help
      </Link>
      <Link href="/signin" prefetch={false} className={linkClass}>
        Sign in
      </Link>
      <ThemeSwitch />
    </nav>
  </header>
);
