"use client";

import { buttonClass } from "@plugreply/ui/button";
import { useSyncExternalStore } from "react";

type Look = Parameters<typeof buttonClass>[0];

/**
 * Whether a sign-in is kept in this browser. Only its cookie: these pages load nothing, because they must work when the
 * rest doesn't. The cookie of a sign-in that has only begun ends with "-code-verifier".
 */
const hasSignIn = () => /(^|; )sb-[^=;]*-auth-token(\.\d+)?=/.test(document.cookie);
const never = () => () => {};
const useHasSignIn = () => useSyncExternalStore(never, hasSignIn, () => false);

// Plain links, not Next.js's: they load the next page anew, also when our code on this one is broken.

/** Home for somebody who is signed in, the first page for everybody else. */
export function WayHome({ look }: { look?: Look }) {
  const isOwner = useHasSignIn();
  return (
    <a href={isOwner ? "/app" : "/"} className={buttonClass(look)}>
      {isOwner ? "Go to Home" : "Go to the first page"}
    </a>
  );
}

/** Nothing for somebody who is signed in. */
export function WayToSignIn() {
  if (useHasSignIn()) return null;
  return (
    <a href="/signin" className={buttonClass({ variant: "secondary" })}>
      Sign in
    </a>
  );
}

export const WayToHelp = () => (
  <a href="/help" className={buttonClass({ variant: "ghost" })}>
    Help
  </a>
);
