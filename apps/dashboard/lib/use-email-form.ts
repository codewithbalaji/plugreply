import { useRef, useState } from "react";
import { z } from "zod";
import { checkFailed, checkMissing, openGoogle } from "./sign-in";

/** What signing in and signing up share: Google, and an email with the human check. `Way` names the buttons. */
export function useEmailForm<Way extends string>() {
  // Read when a button is pressed, because a password manager can fill it in before React runs.
  const email = useRef<HTMLInputElement>(null);
  const [token, setToken] = useState<string>();
  const [check, setCheck] = useState(0); // a new number asks for a new token
  const [hasFailed, setHasFailed] = useState(false); // the check couldn't load or didn't work
  const [emailError, setEmailError] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<Way | "google">();

  async function google() {
    setError(undefined);
    setBusy("google");
    const problem = await openGoogle();
    if (!problem) return; // the browser is on its way to Google
    setBusy(undefined);
    setError(problem);
  }

  /** A check works once, so each try ends with a new one. */
  async function tryWith(
    way: Way,
    send: (email: string, token: string) => Promise<string | undefined>,
    done: (email: string) => void,
  ) {
    setError(undefined);
    const address = z.email().safeParse(email.current?.value.trim());
    setEmailError(address.success ? undefined : "Enter an email like name@business.in");
    if (!address.success) {
      email.current?.focus(); // the button can be further down, so the message could be off the screen
      return;
    }
    if (!token) {
      setError(hasFailed ? checkFailed : checkMissing);
      if (hasFailed) setCheck(check + 1);
      setHasFailed(false);
      return;
    }
    setBusy(way);
    const problem = await send(address.data, token);
    if (!problem) {
      done(address.data);
      return;
    }
    setBusy(undefined);
    setToken(undefined);
    setCheck(check + 1);
    setError(problem);
  }

  /** For HumanCheck, with `check` as its key. */
  const human = { onToken: setToken, onFailed: setHasFailed };
  return { email, emailError, error, setError, busy, google, tryWith, check, human };
}
