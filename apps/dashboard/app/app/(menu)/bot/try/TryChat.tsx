import type { BotConfig } from "@plugreply/shared/schemas/chat";
import { Button } from "@plugreply/ui/button";
import { Card } from "@plugreply/ui/card";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { env } from "../../../../../env";
import { supabase } from "../../../../../lib/supabase";

/** What the chat window needs to know about the bot (apps/widget/window/config.ts). */
export type TryConfig = Pick<
  BotConfig,
  "name" | "storeName" | "look" | "welcome" | "suggestedQuestions" | "showPoweredBy"
>;

const chat = env.NEXT_PUBLIC_CHAT_URL;
const patienceMs = 15_000;

/** The real chat window, as a try-out with the owner's own sign-in. */
export function TryChat({ publicKey, config }: { publicKey: string; config: TryConfig }) {
  const [state, setState] = useState<"opening" | "ready" | "failed">("opening");
  const frame = useRef<HTMLIFrameElement>(null);

  // Before the frame's page can say anything.
  useLayoutEffect(() => {
    /** The sign-in goes to our own chat address only: the browser drops this when another page is in the frame. */
    function send(accessToken: string) {
      const pageUrl = location.origin + location.pathname;
      const init = { type: "pr:init", v: 1, pageUrl, open: false, config, accessToken };
      frame.current?.contentWindow?.postMessage(init, chat);
    }
    function hear(event: MessageEvent) {
      if (event.origin !== chat || event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === "pr:ready") setState("ready");
      if (event.data?.type !== "pr:hello") return;
      supabase()
        .auth.getSession()
        .then(({ data }) => data.session && send(data.session.access_token));
    }
    window.addEventListener("message", hear);
    // A sign-in lasts an hour. The window needs the new one for a chat that goes on.
    const { data } = supabase().auth.onAuthStateChange((event, session) => {
      if (event === "TOKEN_REFRESHED" && session) send(session.access_token);
    });
    return () => {
      window.removeEventListener("message", hear);
      data.subscription.unsubscribe();
    };
  }, [config]);

  useEffect(() => {
    if (state !== "opening") return;
    const timer = setTimeout(() => setState("failed"), patienceMs);
    return () => clearTimeout(timer);
  }, [state]);

  if (state === "failed") {
    return (
      <Card className="flex flex-col items-start gap-4">
        <p role="alert">The chat didn't open. Check your internet and try again.</p>
        <Button onClick={() => setState("opening")}>Try again</Button>
      </Card>
    );
  }
  return (
    <>
      {state === "opening" && (
        <p role="status" className="text-ink-muted">
          Opening your bot…
        </p>
      )}
      <iframe
        ref={frame}
        title="Try your bot"
        src={`${chat}/w/${publicKey}?preview=1`}
        className={`h-[70dvh] max-h-150 min-h-96 w-full max-w-md rounded-lg border border-border bg-surface ${state === "ready" ? "" : "invisible"}`}
      />
    </>
  );
}
