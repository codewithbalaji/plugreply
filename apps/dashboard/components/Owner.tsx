"use client";

import type { KeepAccountResponse } from "@bellreply/shared/schemas/deleting";
import {
  type OwnerWelcome,
  ownerWelcome,
  ownerWelcomeColumns,
} from "@bellreply/shared/schemas/welcome";
import { Button } from "@bellreply/ui/button";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { usePathname, useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { DeletedAccount, KeptAccount } from "./DeletedAccount";
import { Waiting } from "./Waiting";
import { WayToHelp } from "./WaysOut";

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
} & OwnerWelcome;
type Changes = {
  reload: () => void;
  /** The owner has just deleted the bot. The first setup screen says so. */
  botIsDeleted: boolean;
  botDeleted: () => void;
  accountDeleted: (at: string) => void;
  /** The welcome page or the changed answers are saved. */
  welcomeSaved: () => void;
  newsChanged: (change: Partial<OwnerWelcome["news"]>) => void;
};
const nothing = () => {};
/** For a deleted account, which shows nothing of this. */
const unknown: OwnerWelcome = {
  needsWelcome: false,
  isWaiting: false,
  answers: null,
  news: { emailSince: null, whatsappSince: null, whatsapp: null },
};
const OwnerContext = createContext<Owner & Changes>({
  ...unknown,
  email: "",
  reload: nothing,
  botIsDeleted: false,
  botDeleted: nothing,
  accountDeleted: nothing,
  welcomeSaved: nothing,
  newsChanged: nothing,
});

const openWithoutBot = ["/app/settings", "/app/plan"];

/** Where this owner belongs, when it isn't here. */
function wayOn(owner: Owner, here: string) {
  if (owner.needsWelcome) return here === "/app/welcome" ? undefined : "/app/welcome";
  if (owner.isWaiting) return undefined; // the same screen at every address
  if (here === "/app/setup") return owner.bot && "/app/setup/reading";
  if (owner.bot) return here === "/app/welcome" ? "/app" : undefined;
  return openWithoutBot.includes(here) ? undefined : "/app/setup";
}

/** The signed-in owner and their bot, on every screen under /app. */
export const useOwner = () => useContext(OwnerContext);

/**
 * Loads the owner in the browser, with their own sign-in. Until then the page shows nothing of theirs.
 * Signed out goes to sign-in. A deleted account opens nothing but the way back. Then the welcome page, once for every
 * owner, and the waiting screen until we let them in. No bot yet goes to setup, and setup with a bot goes on to its
 * progress. Settings and the plan open without a bot too: somebody who deleted it can still cancel the plan and delete
 * the account.
 */
export function OwnerGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const here = usePathname();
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
      const { data, error } = await supabase().auth.getSession();
      if (stale) return;
      if (!data.session) {
        // Without internet an old sign-in can't be renewed. The owner is still signed in.
        if (isAuthRetryableFetchError(error)) return setFailed(true);
        router.replace("/signin");
        return;
      }
      const signal = AbortSignal.timeout(20_000);
      const [bots, account] = await Promise.all([
        supabase()
          .from("bots")
          .select("id, name, store_name, website_url, public_key, confirmed_url")
          .order("created_at")
          .limit(1)
          .abortSignal(signal),
        supabase()
          .from("accounts")
          .select(`deleted_at, ${ownerWelcomeColumns}`)
          .abortSignal(signal)
          .single(),
      ]);
      if (stale) return;
      const deletedAt = account.data?.deleted_at;
      const welcome = deletedAt ? unknown : ownerWelcome.safeParse(account.data).data;
      const isLoaded = !bots.error && !account.error && !!welcome;
      setFailed(!isLoaded);
      if (!isLoaded) return;
      const email = data.session.user.email ?? "";
      setOwner({ email, bot: bots.data[0], deletedAt, ...welcome });
    }
    load();
    return () => {
      stale = true;
    };
  }, [router, attempt]);

  const goTo = owner && !owner.deletedAt && !kept ? wayOn(owner, here) : undefined;
  useEffect(() => {
    if (goTo) router.replace(goTo);
  }, [goTo, router]);

  const reload = () => {
    setFailed(false);
    setAttempt((n) => n + 1);
  };
  // Loading again can fail too. Then the screen keeps what it has.
  if (failed && !owner) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-4 text-center">
        <p role="alert">We couldn't load your account. Check your internet and try again.</p>
        <Button onClick={reload}>Try again</Button>
        <WayToHelp />
      </main>
    );
  }
  if (!owner || goTo) {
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
  const welcomeSaved = () => {
    setOwner(undefined); // what comes next isn't known yet
    reload();
  };
  const newsChanged: Changes["newsChanged"] = (change) =>
    setOwner((now) => now && { ...now, news: { ...now.news, ...change } });
  const changes = {
    reload,
    botIsDeleted,
    botDeleted,
    accountDeleted,
    welcomeSaved,
    newsChanged,
  };
  return (
    <OwnerContext value={{ ...owner, ...changes }}>
      {owner.isWaiting && here !== "/app/settings" ? <Waiting /> : children}
    </OwnerContext>
  );
}
