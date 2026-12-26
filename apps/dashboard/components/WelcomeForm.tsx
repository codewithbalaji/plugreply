import {
  answersRequest,
  businessKinds,
  heardFromPlaces,
  type OwnerWelcome,
  welcomeRequest,
} from "@bellreply/shared/schemas/welcome";
import { termsVersion, yesWords } from "@bellreply/shared/yes-words";
import { Button } from "@bellreply/ui/button";
import { Checkbox } from "@bellreply/ui/checkbox";
import { TextInput } from "@bellreply/ui/text-input";
import Link from "next/link";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { ask } from "../lib/send";
import { Choice } from "./Choice";
import { useOwner } from "./Owner";
import { Problem } from "./PaymentPage";

/** In a new tab, so that nothing typed is lost. The space above and below makes it big enough for a thumb. */
const ToRead = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link
    href={href}
    target="_blank"
    className="rounded-md py-4 font-semibold text-action-text underline outline-none focus-visible:shadow-focus"
  >
    {children}
  </Link>
);

const [beforeTerms, afterTerms] = yesWords.terms.split("the Terms");

/**
 * The questions of the welcome page, with the Terms and the news. With `before` it is "Change my answers": only the
 * questions, with those answers filled in. An owner with a bot isn't asked for the website, because we know it.
 */
export function WelcomeForm(props: { before?: OwnerWelcome["answers"]; children?: ReactNode }) {
  const { bot, reload, welcomeSaved } = useOwner();
  const { before } = props;
  const form = useRef<HTMLFormElement>(null);
  const [website, setWebsite] = useState(before?.website ?? "");
  const [noWebsite, setNoWebsite] = useState(!!before && !before.website);
  const [kind, setKind] = useState<string>(before?.kind ?? "");
  const [heardFrom, setHeardFrom] = useState<string>(before?.heardFrom ?? "");
  const [terms, setTerms] = useState(false);
  const [byEmail, setByEmail] = useState(false);
  const [byWhatsapp, setByWhatsapp] = useState(false);
  const [whatsapp, setWhatsapp] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState(0); // how often

  // The first wrong field, or else the button, which was off while we waited.
  useEffect(() => {
    if (!refused) return;
    const wrong = form.current?.querySelector<HTMLElement>("[aria-invalid]");
    (wrong ?? form.current?.querySelector<HTMLElement>("[type=submit]"))?.focus();
  }, [refused]);

  function refuse(fields: Record<string, string>, error?: string) {
    setErrors(fields);
    // Words about a field that isn't here must still show.
    const isShown = Object.keys(fields).some((name) => form.current?.elements.namedItem(name));
    setProblem(isShown ? undefined : error);
    setRefused((n) => n + 1);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const answers = { website: bot ? undefined : noWebsite ? null : website, kind, heardFrom };
    const body = before
      ? answers
      : {
          ...answers,
          terms: terms ? termsVersion : undefined,
          newsByEmail: byEmail,
          newsByWhatsapp: byWhatsapp ? whatsapp : null,
        };
    const typed = (before ? answersRequest : welcomeRequest).safeParse(body);
    if (!typed.success) {
      const { issues } = typed.error;
      refuse(Object.fromEntries(issues.map(({ path, message }) => [String(path[0]), message])));
      return;
    }
    setErrors({});
    setProblem(undefined);
    setBusy(true);
    const { data, error, fields } = await ask(before ? "PUT" : "POST", "/api/welcome", body);
    if (data) return welcomeSaved();
    setBusy(false);
    refuse(fields ?? {}, error);
    reload(); // the answer can get lost, or another tab was faster. What is typed here stays.
  }

  return (
    <form ref={form} onSubmit={save} noValidate className="flex w-full flex-col gap-5">
      {!bot && (
        <div className="flex flex-col gap-1.5">
          <TextInput
            label="Your website"
            name="website"
            inputMode="url"
            autoComplete="url"
            autoCapitalize="none"
            placeholder="yourbusiness.in"
            value={noWebsite ? "" : website}
            onChange={(event) => {
              setWebsite(event.target.value);
              setNoWebsite(false);
            }}
            error={errors.website}
          />
          <Checkbox
            checked={noWebsite}
            onChange={(event) => {
              setNoWebsite(event.target.checked);
              setErrors(({ website: _, ...others }) => others);
            }}
          >
            I don't have one yet
          </Checkbox>
        </div>
      )}
      <Choice
        label="Kind of business"
        name="kind"
        choices={businessKinds}
        value={kind}
        onChange={(event) => setKind(event.target.value)}
        error={errors.kind}
      />
      <Choice
        label="How did you hear of us?"
        name="heardFrom"
        choices={heardFromPlaces}
        value={heardFrom}
        onChange={(event) => setHeardFrom(event.target.value)}
        error={errors.heardFrom}
      />
      {!before && (
        <>
          <Checkbox
            name="terms"
            checked={terms}
            onChange={(event) => {
              setTerms(event.target.checked);
              setErrors(({ terms: _, ...others }) => others);
            }}
            error={errors.terms}
          >
            {beforeTerms}
            <ToRead href="/terms">the Terms</ToRead>
            {afterTerms}
          </Checkbox>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-label">News, only if you like:</legend>
            <Checkbox checked={byEmail} onChange={(event) => setByEmail(event.target.checked)}>
              {yesWords.email}
            </Checkbox>
            <Checkbox
              checked={byWhatsapp}
              onChange={(event) => setByWhatsapp(event.target.checked)}
            >
              {yesWords.whatsapp}
            </Checkbox>
            {byWhatsapp && (
              <WhatsappNumber
                name="newsByWhatsapp"
                value={whatsapp}
                onChange={(event) => setWhatsapp(event.target.value)}
                error={errors.newsByWhatsapp}
              />
            )}
          </fieldset>
        </>
      )}
      <Problem>{problem}</Problem>
      <Button type="submit" size="lg" disabled={busy}>
        {busy ? "Saving…" : before ? "Save my answers" : "Go on"}
      </Button>
      {!before && (
        <p className="text-small text-ink-muted">
          You can stop in Settings. What we do with it: <ToRead href="/privacy">Privacy</ToRead>
        </p>
      )}
      {props.children}
    </form>
  );
}

/** Only for our news. The bot's WhatsApp button, which visitors see, has a field of its own. */
export const WhatsappNumber = (props: Omit<Parameters<typeof TextInput>[0], "label" | "hint">) => (
  <TextInput
    label="Your WhatsApp number"
    hint="Your visitors don't see it. With country code if outside India, like +44."
    type="tel"
    autoComplete="tel"
    {...props}
  />
);
