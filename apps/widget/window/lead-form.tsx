import { words } from "@bellreply/shared/i18n/en";
import { limits } from "@bellreply/shared/limits";
import { phoneNumber } from "@bellreply/shared/phone";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { composing } from "./app";
import type { Details, Wrong } from "./chat";

/** No `name` on the boxes, so what is typed can never get into an address. */
const boxes = [
  { box: "name", label: words.yourName, type: "text", fill: "name", max: 200 },
  { box: "phone", label: words.yourPhone, type: "tel", fill: "tel", max: 100 },
  { box: "email", label: words.yourEmail, type: "email", fill: "email", max: 500 },
] as const;

/** What we can see without our server. It checks everything again, and has the last word. */
function check({ phone, email }: Details): Wrong | null {
  if (!phone.trim() && !email.trim()) return { phone: words.phoneOrEmail };
  const wrong: Wrong = {};
  if (phone.trim() && !phoneNumber(phone)) wrong.phone = words.phoneWrong;
  const address = email.trim();
  if (address && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || address.length > limits.email)) {
    wrong.email = words.emailWrong;
  }
  return wrong.phone || wrong.email ? wrong : null;
}

type Props = {
  consentText: string;
  offline: boolean;
  /** Gives back what is wrong. After null the form is gone. */
  send: (details: Details) => Promise<Wrong | null>;
  skip: () => void;
};

/** The form for a name and phone, in the chat. It never takes the cursor by itself. */
export function LeadForm({ consentText, offline, send, skip }: Props) {
  const [typed, setTyped] = useState<Details>({ name: "", phone: "", email: "" });
  const [wrong, setWrong] = useState<Wrong>({});
  const [sending, setSending] = useState(false);
  const [refused, setRefused] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  const problem = wrong.offline ? offline && words.offline : wrong.sending;

  useLayoutEffect(() => {
    if (!refused) return;
    const box = form.current?.querySelector<HTMLElement>("[aria-invalid=true]");
    if (box) box.focus();
    // A message pushed the button down, and it is needed again.
    else form.current?.querySelector(".go")?.scrollIntoView({ block: "nearest" });
  }, [refused]);

  async function submit() {
    if (sending) return;
    let found = check(typed);
    const waited = !found;
    if (!found) {
      setWrong({});
      setSending(true);
      found = await send(typed);
      if (!found) return;
      setSending(false);
    }
    setWrong(found);
    // To the first wrong box, unless the visitor went on to something else while we were sending.
    const active = document.activeElement;
    const away = waited && active !== document.body && !form.current?.contains(active);
    if (!away) setRefused(refused + 1);
  }

  return (
    <div class="lead">
      <p id="lead">{words.wantContact}</p>
      {/* A screen reader says the line above when the form comes, and not every box and button too. */}
      <form
        ref={form}
        aria-labelledby="lead"
        aria-live="off"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {boxes.map(({ box, label, type, fill, max }, i) => (
          <div key={box}>
            <label for={`lead-${box}`}>{label}</label>
            <input
              id={`lead-${box}`}
              type={type}
              list={undefined} // none, but Preact's types ask for it
              autocomplete={fill}
              maxLength={max}
              enterkeyhint={i < 2 ? "next" : "done"}
              readOnly={sending}
              aria-invalid={!!wrong[box]}
              aria-describedby={
                wrong[box] ? `lead-${box}-wrong` : box === "phone" ? "lead-phone-hint" : undefined
              }
              value={typed[box]}
              onInput={(event) => {
                const { value } = event.currentTarget;
                // The phone can fill in all boxes at once, before anything is drawn again.
                setTyped((before) => ({ ...before, [box]: value }));
                setWrong(({ phone, ...others }) => ({
                  ...others,
                  // An email is an answer to that one too.
                  phone: box === "email" && phone === words.phoneOrEmail ? undefined : phone,
                  [box]: undefined,
                }));
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || composing(event)) return;
                // Only the button under the sentence is a yes. Enter goes on to the next box, and then to it.
                event.preventDefault();
                form.current?.querySelectorAll<HTMLElement>("input, .go")[i + 1]?.focus();
              }}
            />
            {box === "phone" && !wrong.phone && (
              <p id="lead-phone-hint" class="hint">
                {words.phoneHint}
              </p>
            )}
            {wrong[box] && (
              <p id={`lead-${box}-wrong`} class="wrong" role="alert">
                {wrong[box]}
              </p>
            )}
          </div>
        ))}
        {problem && (
          <p class="problem" role="alert">
            {problem}
          </p>
        )}
        <p id="lead-consent" class="consent">
          {consentText}
        </p>
        <div class="contact">
          <button
            type="submit"
            class="pill go"
            aria-describedby="lead-consent"
            aria-disabled={sending}
          >
            {sending ? words.sending : words.sendDetails}
          </button>
          <button type="button" class="pill" disabled={sending} onClick={skip}>
            {words.skip}
          </button>
        </div>
      </form>
    </div>
  );
}
