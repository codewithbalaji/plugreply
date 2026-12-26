import type { BotConfig } from "@plugreply/shared/schemas/chat";
import { Button } from "@plugreply/ui/button";
import { Card } from "@plugreply/ui/card";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { env } from "../../../../../env";
import { supabase } from "../../../../../lib/supabase";

/** What the chat window needs to know about the bot (apps/widget/window/config.ts). */
export type TryConfig = Pick<
  BotConfig,
  "name" | "storeName" | "look" | "welcome" | "suggestedQuestions" | "showPoweredBy"
>;

/** A question for the chat, from a button outside it. `fresh`: in a new chat, as the next visitor would ask. */
export type Ask = { text: string; fresh: boolean };
/** What the chat is doing. `question`: the last one, once its answer is there. */
export type ChatState = { busy: boolean; question: string | null };

const chat = env.NEXT_PUBLIC_CHAT_URL;
const patienceMs = 15_000;

type Props = {
  publicKey: string;
  /** Each new one goes to the window at once. The chat in it stays. */
  config: TryConfig;
  title: string;
  opening: string;
  /** What the owner reads when the window doesn't come. */
  problem: string;
  /** Begin a new chat each time, and don't remember it. */
  fresh?: boolean;
  /** Each new one is asked once, when the chat isn't busy. */
  ask?: Ask;
  onChat?: (state: ChatState) => void;
  /** How big it is. It stays so, whatever happens, so nothing around it jumps. */
  className: string;
};

/** The real chat window, as a try-out with the owner's own sign-in. */
export function TryChat(props: Props) {
  const { publicKey, config, title, opening, problem, fresh = false, className } = props;
  const { ask, onChat } = props;
  const [state, setState] = useState<"opening" | "ready" | "failed">("opening");
  const frame = useRef<HTMLIFrameElement>(null);
  /** The owner's sign-in, once the window in the frame has said hello. Each hello makes a new object, and an answer. */
  const [signIn, setSignIn] = useState<{ accessToken: string }>();

  const heard = useEffectEvent((state: ChatState) => onChat?.(state));

  // Before the frame's page can say anything.
  useLayoutEffect(() => {
    function hear(event: MessageEvent) {
      if (event.origin !== chat || event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === "pr:ready") setState("ready");
      if (event.data?.type === "pr:chat") {
        const { busy, question } = event.data;
        heard({ busy: busy === true, question: typeof question === "string" ? question : null });
      }
      if (event.data?.type !== "pr:hello") return;
      supabase()
        .auth.getSession()
        .then(({ data }) => data.session && setSignIn({ accessToken: data.session.access_token }));
    }
    window.addEventListener("message", hear);
    // A sign-in lasts an hour. The window needs the new one for a chat that goes on.
    const { data } = supabase().auth.onAuthStateChange((event, session) => {
      if (event !== "TOKEN_REFRESHED" || !session) return;
      setSignIn((before) => before && { accessToken: session.access_token });
    });
    return () => {
      window.removeEventListener("message", hear);
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!signIn) return;
    const pageUrl = location.origin + location.pathname;
    const init = { type: "pr:init", v: 1, pageUrl, open: false, fresh, config, ...signIn };
    // To our own chat address only: the browser drops this when another page is in the frame.
    frame.current?.contentWindow?.postMessage(init, chat);
  }, [signIn, config, fresh]);

  useEffect(() => {
    if (!ask) return;
    // The answer comes there, and on a phone the chat can be out of sight.
    frame.current?.scrollIntoView({ block: "nearest" });
    frame.current?.focus({ preventScroll: true });
    frame.current?.contentWindow?.postMessage({ type: "pr:ask", v: 1, ...ask }, chat);
  }, [ask]);

  useEffect(() => {
    if (state !== "opening") return;
    const timer = setTimeout(() => {
      setSignIn(undefined);
      setState("failed");
    }, patienceMs);
    return () => clearTimeout(timer);
  }, [state]);

  return (
    <div className={`relative w-full ${className}`}>
      {state === "opening" && (
        <p role="status" className="absolute text-ink-muted">
          {opening}
        </p>
      )}
      {state === "failed" ? (
        <Card className="flex flex-col items-start gap-4">
          <p role="alert">{problem}</p>
          <Button onClick={() => setState("opening")}>Try again</Button>
        </Card>
      ) : (
        <iframe
          ref={frame}
          title={title}
          src={`${chat}/w/${publicKey}?preview=1`}
          className={`size-full rounded-lg border border-border bg-surface ${state === "ready" ? "" : "invisible"}`}
        />
      )}
    </div>
  );
}
