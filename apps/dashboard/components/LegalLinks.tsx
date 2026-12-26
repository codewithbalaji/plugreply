import Link from "next/link";

const linkClass =
  "inline-flex min-h-12 items-center rounded-md px-2 underline outline-none focus-visible:shadow-focus";

/** Small, under the front page, sign-in and sign-up. */
export function LegalLinks() {
  return (
    <p className="text-center text-small text-ink-muted">
      <Link href="/help" className={linkClass}>
        Help
      </Link>
      <Link href="/privacy" className={linkClass}>
        Privacy
      </Link>
      <Link href="/terms" className={linkClass}>
        Terms
      </Link>
    </p>
  );
}
