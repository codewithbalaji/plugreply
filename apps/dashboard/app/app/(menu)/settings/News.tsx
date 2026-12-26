import { indianMobile, readablePhone } from "@bellreply/shared/phone";
import {
  type OwnerWelcome,
  type YesRequest,
  type YesResponse,
  yesRequest,
} from "@bellreply/shared/schemas/welcome";
import { yesWords } from "@bellreply/shared/yes-words";
import { Button } from "@bellreply/ui/button";
import { Card } from "@bellreply/ui/card";
import { Checkbox } from "@bellreply/ui/checkbox";
import { type FormEvent, useRef, useState } from "react";
import { useOwner } from "../../../../components/Owner";
import { Problem } from "../../../../components/PaymentPage";
import { WhatsappNumber } from "../../../../components/WelcomeForm";
import { ask } from "../../../../lib/send";

/** The two yeses to our news. A tap saves at once, and off is as easy as on. */
export function News() {
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="font-heading text-h3">News and offers</h2>
      <ByEmail />
      <OnWhatsapp />
    </Card>
  );
}

function useYes() {
  const { newsChanged, reload } = useOwner();
  /** The answer that is being saved. */
  const [saving, setSaving] = useState<boolean>();
  const [error, setError] = useState<string>();

  /** True when it is saved. */
  async function save(
    yes: YesRequest,
    change: (since: string | null) => Partial<OwnerWelcome["news"]>,
  ) {
    if (saving !== undefined) return false; // one after the other
    const wrong = yesRequest.safeParse(yes).error?.issues[0]?.message;
    setError(wrong);
    if (wrong) return false;
    setSaving(yes.on);
    const { data, error } = await ask<YesResponse>("POST", "/api/account/yes", yes);
    setSaving(undefined);
    setError(error);
    if (data) newsChanged(change(data.since));
    else reload(); // it can be saved all the same
    return !!data;
  }
  return { saving, error, setError, save };
}

/** "3 January 2027", in India. */
const day = (at: string) =>
  new Date(at).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });

/** Always there, so that a screen reader hears when the words change. */
const State = (props: { isSaving: boolean; since: string | null; number?: string | null }) => (
  <p aria-live="polite" className="text-small text-ink-muted">
    {props.isSaving
      ? "Saving…"
      : props.since &&
        `You said yes on ${day(props.since)}.${props.number ? ` Your number for this: ${readablePhone(props.number)}` : ""}`}
  </p>
);

function ByEmail() {
  const { emailSince } = useOwner().news;
  const { saving, error, save } = useYes();
  return (
    <div className="flex flex-col gap-1.5">
      <Checkbox
        checked={saving ?? !!emailSince}
        onChange={(event) =>
          save({ what: "email", on: event.target.checked }, (since) => ({ emailSince: since }))
        }
      >
        {yesWords.email}
      </Checkbox>
      <State isSaving={saving !== undefined} since={emailSince} />
      <Problem>{error}</Problem>
    </div>
  );
}

function OnWhatsapp() {
  const { whatsappSince, whatsapp } = useOwner().news;
  const { saving, error, setError, save } = useYes();
  const [isAsking, setIsAsking] = useState(false);
  const [typed, setTyped] = useState("");
  const box = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const asks = isAsking && !whatsappSince;

  function tick(on: boolean) {
    if (whatsappSince) {
      save({ what: "whatsapp", on: false }, () => ({ whatsappSince: null, whatsapp: null }));
    } else if (saving === undefined) {
      setIsAsking(on); // nothing is saved before the number is there
      setError(undefined);
    }
  }
  async function saveNumber(event: FormEvent) {
    event.preventDefault();
    const isSaved = await save({ what: "whatsapp", on: true, whatsapp: typed }, (since) => ({
      whatsappSince: since,
      whatsapp: indianMobile(typed),
    }));
    if (isSaved) {
      setIsAsking(false);
      setTyped("");
    }
    (isSaved ? box : field).current?.focus();
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Checkbox
        ref={box}
        checked={saving ?? (!!whatsappSince || asks)}
        onChange={(event) => tick(event.target.checked)}
      >
        {yesWords.whatsapp}
      </Checkbox>
      {asks && (
        <form onSubmit={saveNumber} noValidate className="flex flex-col items-start gap-3">
          <div className="w-full">
            <WhatsappNumber
              ref={field}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              error={error}
            />
          </div>
          <Button type="submit" variant="secondary">
            Save number
          </Button>
        </form>
      )}
      <State isSaving={saving !== undefined} since={whatsappSince} number={whatsapp} />
      {!asks && <Problem>{error}</Problem>}
    </div>
  );
}
