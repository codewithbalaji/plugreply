import { Button } from "@plugreply/ui/button";
import { Card } from "@plugreply/ui/card";
import { useEffect, useState } from "react";
import { HumanCheck } from "../../../../components/HumanCheck";
import { useOwner } from "../../../../components/Owner";
import { hasPassword } from "../../../../lib/password";
import { checkMissing, sendPasswordLink } from "../../../../lib/sign-in";

/** The first password and a new one both start with an emailed link, as "Forgot password?" on the sign-in page does. */
export function Password() {
  const { email } = useOwner();
  const [isSet, setIsSet] = useState<boolean>();
  const [token, setToken] = useState<string>();
  const [check, setCheck] = useState(0); // a new number asks for a new token
  const [state, setState] = useState<"ready" | "busy" | "sent">("ready");
  const [error, setError] = useState<string>();

  useEffect(() => {
    hasPassword().then(setIsSet);
  }, []);

  async function send() {
    setError(token ? undefined : checkMissing);
    if (!token) return;
    setState("busy");
    const problem = await sendPasswordLink(email, token, true);
    setToken(undefined);
    setCheck(check + 1);
    setError(problem);
    setState(problem ? "ready" : "sent");
  }

  return (
    <Card className="flex flex-col items-start gap-4">
      <h2 className="font-heading text-h3">Password</h2>
      <p aria-live="polite" className="w-full break-words">
        {state === "sent"
          ? `We've sent a link to ${email}. Tap it to choose your password. It works once, for 1 hour.`
          : "We'll email you a link. It opens the page where you choose it."}
      </p>
      {state !== "sent" && (
        <>
          <HumanCheck key={check} onToken={setToken} />
          {error && (
            <p role="alert" className="font-semibold text-error">
              {error}
            </p>
          )}
          <Button variant="secondary" onClick={send} disabled={state === "busy"}>
            {state === "busy" ? "Sending…" : isSet === false ? "Set a password" : "Change password"}
          </Button>
        </>
      )}
    </Card>
  );
}
