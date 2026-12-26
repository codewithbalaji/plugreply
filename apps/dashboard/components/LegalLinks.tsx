import Link from "next/link";

const linkClass =
  "inline-flex min-h-12 items-center rounded-md px-2 underline outline-none focus-visible:shadow-focus";

/** Small, under the pages for everybody, sign-in and sign-up. */
export function LegalLinks() {
  return (
    <p className="text-center text-small text-ink-muted">
      <Link href="/help" prefetch={false} className={linkClass}>
        Help
      </Link>
      <Link href="/privacy" prefetch={false} className={linkClass}>
        Privacy
      </Link>
      <Link href="/terms" prefetch={false} className={linkClass}>
        Terms
      </Link>
    </p>
  );
}
