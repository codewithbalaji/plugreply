import Link from "next/link";
import { AccountButton, wide } from "./AccountButton";
import { Logo } from "./Logo";
import { SiteMenu } from "./SiteMenu";
import { ThemeSwitch } from "./ThemeSwitch";

const places = [
  { href: "/#how", name: "How it works" },
  { href: "/#why", name: "Why BellReply" },
  { href: "/pricing", name: "Prices" },
  { href: "/help", name: "Help" },
];
const linkClass =
  "flex min-h-12 items-center rounded-md px-3 font-semibold whitespace-nowrap text-ink outline-none hover:text-action-text focus-visible:shadow-focus aria-[current=page]:text-action-text aria-[current=page]:underline aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8";

/**
 * On top of every page that is open to everybody, outside its <main>. From 70rem on (`bar` in globals.css) the links
 * stand in the bar; below that they don't fit, and SiteMenu has them. `here` marks the page that is open.
 */
export function SiteHeader({ here }: { here?: "/pricing" | "/help" }) {
  const links = places.map(({ href, name }) => (
    <Link
      key={href}
      href={href}
      prefetch={false}
      aria-current={href === here ? "page" : undefined}
      className={linkClass}
    >
      {name}
    </Link>
  ));
  const signIn = (
    <Link href="/signin" prefetch={false} className={linkClass}>
      Sign in
    </Link>
  );
  return (
    <header className="site-bar sticky top-0 z-10 h-16 border-b border-border bg-bg lg:h-18">
      <div className={`${wide} flex h-full items-center gap-1 bar:gap-2`}>
        <Link
          href="/"
          prefetch={false}
          className="inline-flex min-h-12 shrink-0 items-center rounded-md outline-none focus-visible:shadow-focus"
        >
          <Logo height={40} className="h-9 w-auto lg:h-10" />
        </Link>
        <nav aria-label="Main" className="ml-4 hidden bar:flex">
          {links}
        </nav>
        <div className="ml-auto flex items-center gap-1 bar:gap-2">
          <div className="hidden bar:block">{signIn}</div>
          <ThemeSwitch />
          <div className="hidden bar:block">
            <AccountButton size="md" />
          </div>
          <SiteMenu>
            <nav aria-label="Main">{links}</nav>
            <div className="mt-2 flex flex-col gap-2 border-t border-border pt-2">
              {signIn}
              <AccountButton size="md" />
            </div>
          </SiteMenu>
        </div>
      </div>
    </header>
  );
}
