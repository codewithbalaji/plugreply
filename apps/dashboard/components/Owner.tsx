"use client";

import type { KeepAccountResponse } from "@plugreply/shared/schemas/deleting";
import { Button } from "@plugreply/ui/button";
import { usePathname, useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { DeletedAccount, KeptAccount } from "./DeletedAccount";

type Bot = {
  id: string;
  name: string;
  store_name: string;
  website_url: string;
  public_key: string;
  confirmed_url: string | null;
};
type Owner = {
  email: string;
  bot?: Bot;
  /** The account is deleted since then, and the owner can still keep it. */
  deletedAt?: string | null;
};
type Changes = {
  reload: () => void;
  /** The owner has just deleted the bot. The first setup screen says so. */
  botIsDeleted: boolean;
  botDeleted: () => void;
  accountDeleted: (at: string) => void;
};
const nothing = () => {};
const OwnerContext = createContext<Owner & Changes>({
  email: "",
  reload: nothing,
  botIsDeleted: false,
  botDeleted: nothing,
  accountDeleted: nothing,
});

const openWithoutBot = ["/app/settings", "/app/plan"];

/** The signed-in owner and their bot, on every screen under /app. */
export const useOwner = () => useContext(OwnerContext);

/**
 * Loads the owner in the browser, with their own sign-in. Until then the page shows nothing of theirs.
 * Signed out goes to sign-in, no bot yet goes to setup, and setup with a bot goes on to its progress. Settings and the
 * plan open without a bot too: somebody who deleted it can still cancel the plan and delete the account. A deleted
 * account opens nothing but the way back.
 */
export function OwnerGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const here = usePathname();
  const inSetup = here === "/app/setup";
  const [owner, setOwner] = useState<Owner>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [botIsDeleted, setBotIsDeleted] = useState(false);
  const [kept, setKept] = useState<KeepAccountResponse>();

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
      const [bots, account] = await Promise.all([
        supabase()
          .from("bots")
          .select("id, name, store_name, website_url, public_key, confirmed_url")
          .order("created_at")
          .limit(1),
        supabase().from("accounts").select("deleted_at").single(),
      ]);
      if (stale) return;
      const isLoaded = !bots.error && !account.error;
      setFailed(!isLoaded);
      if (!isLoaded) return;
      const email = data.session.user.email ?? "";
      setOwner({ email, bot: bots.data[0], deletedAt: account.data.deleted_at });
    }
    load();
    return () => {
      stale = true;
    };
  }, [router, attempt]);

  const needsBot = !inSetup && !openWithoutBot.includes(here);
  const wrongPlace = owner && !owner.deletedAt && !kept && (owner.bot ? inSetup : needsBot);
  useEffect(() => {
    if (wrongPlace) router.replace(inSetup ? "/app/setup/reading" : "/app/setup");
  }, [wrongPlace, inSetup, router]);

  const reload = () => setAttempt((n) => n + 1);
  // Loading again can fail too. Then the screen keeps what it has.
  if (failed && !owner) {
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
  if (owner.deletedAt) {
    const { deletedAt } = owner;
    return (
      <DeletedAccount
        deletedAt={deletedAt}
        kept={(answer) => {
          setKept(answer);
          setOwner(undefined); // the bot was hidden, so it isn't known yet
          reload();
        }}
        reload={reload}
      />
    );
  }
  if (kept) {
    const goOn = () => {
      setKept(undefined);
      router.replace("/app");
    };
    return <KeptAccount hasBot={!!owner.bot} wasPaid={kept.wasPaid} goOn={goOn} />;
  }
  const botDeleted = () => {
    setBotIsDeleted(true);
    setOwner({ ...owner, bot: undefined });
    reload(); // the biggest plan has room for more bots
  };
  const accountDeleted = (deletedAt: string) => setOwner({ ...owner, deletedAt });
  return (
    <OwnerContext value={{ ...owner, reload, botIsDeleted, botDeleted, accountDeleted }}>
      {children}
    </OwnerContext>
  );
}
