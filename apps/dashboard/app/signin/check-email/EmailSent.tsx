"use client";

import { Button, buttonClass } from "@plugreply/ui/button";
import Link from "next/link";
import { useEffect, useState } from "react";
import { HumanCheck } from "../../../components/HumanCheck";
import { rememberedEmail, sendLink } from "../../../lib/sign-in";

export function EmailSent() {
  const [email, setEmail] = useState<string | null>(null);
  const [wait, setWait] = useState(60); // Supabase also refuses a second link within 60 seconds
  const [token, setToken] = useState<string>();
  const [check, setCheck] = useState(0);
  const [message, setMessage] = useState<string>();

  useEffect(() => setEmail(rememberedEmail()), []);
  useEffect(() => {
    if (wait === 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function sendAgain() {
    if (!email) return;
    if (!token) {
      setMessage("Quick safety check. If you see a box, tick it and try again.");
      return;
    }
    setWait(60);
    const problem = await sendLink(email, token);
    setToken(undefined);
    setCheck(check + 1);
    setMessage(problem ?? "New link sent. Use the newest email.");
  }

  return (
    <>
      <p>
        We sent a sign-in link to {email ? <b className="break-words">{email}</b> : "your email"}.
        Open the email and tap the button. It works once, for 1 hour.
      </p>
      <p className="text-small text-ink-muted">Not there? Check Spam or Promotions.</p>
      {email?.endsWith("@gmail.com") && (
        <a href="https://mail.google.com/" className={buttonClass({ size: "lg" })}>
          Open Gmail
        </a>
      )}
      {email && (
        <>
          <HumanCheck key={check} onToken={setToken} />
          <Button variant="secondary" onClick={sendAgain} disabled={wait > 0}>
            {wait > 0 ? `Send again in ${wait} sec` : "Send again"}
          </Button>
        </>
      )}
      <p role="status" className="font-semibold empty:hidden">
        {message}
      </p>
      <Link href="/signin" className={buttonClass({ variant: "ghost" })}>
        Use a different email
      </Link>
    </>
  );
}
