"use client";

import { Button, buttonClass } from "@bellreply/ui/button";
import Link from "next/link";
import { useEffect, useState } from "react";
import { HumanCheck } from "../../../components/HumanCheck";
import {
  checkFailed,
  checkMissing,
  type LinkFor,
  rememberedEmail,
  rememberedLink,
  sendLink,
  sendPasswordLink,
} from "../../../lib/sign-in";

/**
 * The same words whether the email has an account or not. After "Forgot password?" nothing goes out without one, so there
 * it says "if".
 */
const words: Record<LinkFor, [before: string, after: string]> = {
  signin: ["We sent a sign-in link to ", ". Open the email and tap the button."],
  signup: ["We've sent a link to ", ". Tap it to go on."],
  password: [
    "If there is an account for ",
    ", we've sent a link there. Tap it to choose a password.",
  ],
};

export function EmailSent() {
  const [email, setEmail] = useState<string | null>(null);
  const [link, setLink] = useState<LinkFor>("signin");
  const [wait, setWait] = useState(60); // Supabase also refuses a second link within 60 seconds
  const [token, setToken] = useState<string>();
  const [check, setCheck] = useState(0);
  const [hasFailed, setHasFailed] = useState(false); // the check, not the email
  const [message, setMessage] = useState<string>();

  useEffect(() => {
    setEmail(rememberedEmail());
    setLink(rememberedLink());
  }, []);
  useEffect(() => {
    if (wait === 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function sendAgain() {
    if (!email) return;
    if (!token) {
      setMessage(hasFailed ? checkFailed : checkMissing);
      if (hasFailed) setCheck(check + 1);
      setHasFailed(false);
      return;
    }
    setWait(60);
    const problem = await (link === "password" ? sendPasswordLink : sendLink)(email, token);
    setToken(undefined);
    setCheck(check + 1);
    setMessage(
      problem ??
        (link === "password"
          ? "Done. Use the newest email."
          : "New link sent. Use the newest email."),
    );
  }

  return (
    <>
      <p>
        {words[link][0]}
        {email ? <b className="break-words">{email}</b> : "your email"}
        {words[link][1]} It works once, for 1 hour.
      </p>
      <p className="text-small text-ink-muted">Not there? Check Spam or Promotions.</p>
      {email?.endsWith("@gmail.com") && (
        <a href="https://mail.google.com/" className={buttonClass({ size: "lg" })}>
          Open Gmail
        </a>
      )}
      {email && (
        <>
          <HumanCheck key={check} onToken={setToken} onFailed={setHasFailed} />
          <Button variant="secondary" onClick={sendAgain} disabled={wait > 0}>
            {wait > 0 ? `Send again in ${wait} sec` : "Send again"}
          </Button>
        </>
      )}
      <p role="status" className="font-semibold empty:hidden">
        {message}
      </p>
      <Link
        href={link === "signup" ? "/signup" : "/signin"}
        className={buttonClass({ variant: "ghost" })}
      >
        Use a different email
      </Link>
    </>
  );
}
