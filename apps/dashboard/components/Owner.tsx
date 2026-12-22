"use client";

import { Button } from "@plugreply/ui/button";
import { usePathname, useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type Owner = { email: string; bot?: { name: string; store_name: string; website_url: string } };
const OwnerContext = createContext<Owner & { reload: () => void }>({ email: "", reload: () => {} });

/** The signed-in owner and their bot, on every screen under /app. */
export const useOwner = () => useContext(OwnerContext);

/**
 * Loads the owner in the browser, with their own sign-in. Until then the page shows nothing of theirs.
 * Signed out goes to sign-in, no bot yet goes to setup.
 */
export function OwnerGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const inSetup = usePathname() === "/app/setup";
  const [owner, setOwner] = useState<Owner>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const { data } = supabase().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") router.replace("/signin");
    });
    return () => data.subscription.unsubscribe();
  }, [router]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new attempt loads again
  useEffect(() => {
    let stale = false;
    async function load() {
      const { data } = await supabase().auth.getSession();
      if (stale) return;
      if (!data.session) {
        router.replace("/signin");
        return;
      }
      const bots = await supabase()
        .from("bots")
        .select("name, store_name, website_url")
        .order("created_at")
        .limit(1);
      if (stale) return;
      setFailed(!!bots.error);
      if (!bots.error) setOwner({ email: data.session.user.email ?? "", bot: bots.data[0] });
    }
    load();
    return () => {
      stale = true;
    };
  }, [router, attempt]);

  const wrongPlace = owner && !!owner.bot === inSetup;
  useEffect(() => {
    if (wrongPlace) router.replace(inSetup ? "/app" : "/app/setup");
  }, [wrongPlace, inSetup, router]);

  const reload = () => setAttempt((n) => n + 1);
  if (failed) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-4 text-center">
        <p role="alert">We couldn't load your account. Check your internet and try again.</p>
        <Button onClick={reload}>Try again</Button>
      </main>
    );
  }
  if (!owner || wrongPlace) {
    return (
      <main className="flex min-h-dvh items-center justify-center p-4">
        <p role="status" className="text-ink-muted">
          One moment…
        </p>
      </main>
    );
  }
  return <OwnerContext value={{ ...owner, reload }}>{children}</OwnerContext>;
}
