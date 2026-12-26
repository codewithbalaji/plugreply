"use client";

import type { ChangeResponse } from "@bellreply/shared/schemas/billing";
import { Button } from "@bellreply/ui/button";
import { type ReactNode, useEffect, useState } from "react";
import { leave } from "../lib/leave";
import { ask } from "../lib/send";

/** Asks our server for a page at Dodo, for paying or for the bills, and goes there. */
export function usePaymentPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  // With the phone's own "back" the browser can show this page again just as it was left: with its button off.
  useEffect(() => {
    const comeBack = (event: PageTransitionEvent) => {
      if (event.persisted) setBusy(false);
    };
    window.addEventListener("pageshow", comeBack);
    return () => window.removeEventListener("pageshow", comeBack);
  }, []);

  /** False: it didn't work, and `error` says why. When it works, `busy` stays until the page is gone. */
  async function go(path: string, body?: unknown): Promise<boolean> {
    setBusy(true);
    setError(undefined);
    const { data, error } = await ask<ChangeResponse>("POST", path, body);
    if (data) {
      leave(data.url ?? "/app/plan"); // without an address there is nothing to pay
      return true;
    }
    setBusy(false);
    setError(error);
    return false;
  }
  return { busy, error, go };
}

/** To Dodo's page with the bills and the payment method. What is open can be paid there too. */
export function BillsButton(props: { variant?: "primary" | "secondary"; children: ReactNode }) {
  const { busy, error, go } = usePaymentPage();
  return (
    <div className="flex flex-col items-start gap-2">
      <Button variant={props.variant} disabled={busy} onClick={() => go("/api/billing/portal")}>
        {busy ? "Opening…" : props.children}
      </Button>
      <Problem>{error}</Problem>
    </div>
  );
}

/** Why it didn't work. */
export const Problem = ({ children }: { children?: string }) =>
  children && (
    <p role="alert" className="text-small font-semibold text-error">
      {children}
    </p>
  );
