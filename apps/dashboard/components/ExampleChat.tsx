import { words } from "@bellreply/shared/i18n/en";
import { consentText } from "@bellreply/shared/schemas/leads";
import { X } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

// Our chat window in the design Classic, drawn as text for the first page. The sizes are those of
// apps/widget/window/window.css: change them together. Nothing in it can be pressed.

const business = "Kaveri Prints";
const pill =
  "inline-flex min-h-12 items-center rounded-xl border-[1.5px] px-3.5 py-2 text-small font-bold";

/** It plays once, message by message (app/globals.css). Without motion or our script everything stands there at once. */
export function ExampleChat() {
  return (
    <Window name={business} letters="KP" caption="An example. The business is made up.">
      <Visitor at="9:41 pm" start={300}>
        Are you open on Sunday?
      </Visitor>
      <Bot at="9:41 pm" start={1800}>
        Yes, from 10&nbsp;am to 2&nbsp;pm.
      </Bot>
      <p className="chat-in mt-2.5 text-small text-ink-muted" style={from(2000)}>
        {words.from} <span className="text-action-text underline">Contact us</span>
      </p>
      <Visitor at="9:42 pm" start={2900}>
        Can I get a discount for 50 pieces?
      </Visitor>
      <Bot at="9:42 pm" start={4300}>
        I'm not sure about that. You can ask us directly.
      </Bot>
      <div className="chat-in" style={from(4600)}>
        <Contact />
      </div>
      {/* The real window scrolls so that the start of the form shows under the answer. */}
      <div
        className="chat-in -mb-4 mt-2.5 self-stretch rounded-t-lg border border-b-0 border-border bg-surface px-3.5 pt-3.5 pb-2"
        style={from(4900)}
      >
        <p className="font-bold">{words.wantContact}</p>
      </div>
    </Window>
  );
}

const Contact = () => (
  <p className="mt-2.5 flex flex-wrap gap-2">
    <span className={`${pill} border-whatsapp bg-whatsapp text-on-whatsapp`}>{words.whatsapp}</span>
    <span className={`${pill} border-border-strong bg-surface`}>{words.email}</span>
  </p>
);

const hotel = "Hill View Stay";

/** On a phone only the messages show, like in the examples above it, and the form is cut off as in ExampleChat. */
export function ExampleForm() {
  return (
    <Window onlyMessages name={hotel} letters="HV" caption="An example. The hotel is made up.">
      <Visitor>Can you host a birthday for 60 guests?</Visitor>
      <Bot>I'm not sure about that. You can ask us directly.</Bot>
      <Contact />
      <div className="mt-2.5 self-stretch rounded-lg border border-border bg-surface p-3.5 max-lg:-mb-4 max-lg:rounded-b-none max-lg:border-b-0 max-lg:pb-2">
        <p className="font-bold">{words.wantContact}</p>
        <div className="max-lg:hidden">
          {[words.yourName, words.yourPhone, words.yourEmail].map((label) => (
            <p key={label} className="mt-2.5 text-small">
              {label}
              <span className="mt-0.5 block h-12 rounded-md border border-border-strong" />
              {label === words.yourPhone && (
                <span className="mt-1 block text-[13px] leading-[18px] text-ink-muted">
                  {words.phoneHint}
                </span>
              )}
            </p>
          ))}
          <p className="mt-2.5 text-[13px] leading-[18px] text-ink-muted">{consentText(hotel)}</p>
          <p className="mt-2.5 flex flex-wrap gap-2">
            <span className={`${pill} border-border-strong bg-action text-on-action`}>
              {words.sendDetails}
            </span>
            <span className={`${pill} border-border-strong bg-surface`}>{words.skip}</span>
          </p>
        </div>
      </div>
    </Window>
  );
}

/** One question and its answer, without the window around it. */
export const ExampleAnswer = (props: { question: string; answer: string; source: ReactNode }) => (
  <div className="flex flex-col items-start text-body">
    <Visitor>{props.question}</Visitor>
    <Bot>{props.answer}</Bot>
    <p className="mt-2 text-small text-ink-muted">
      {words.from} {props.source}
    </p>
  </div>
);

function Window(props: {
  name: string;
  letters: string;
  caption: string;
  onlyMessages?: boolean;
  children: ReactNode;
}) {
  const around = props.onlyMessages ? "max-lg:hidden" : "";
  return (
    <figure className="mx-auto w-full max-w-100">
      <div className="cursor-default overflow-hidden rounded-xl border border-border bg-surface text-[15px] leading-[22px] shadow-lg">
        <div
          className={`${around} flex min-h-18 items-center gap-3 bg-action py-3 pr-2 pl-4 text-on-action`}
        >
          <span
            aria-hidden
            className="grid size-10 shrink-0 place-items-center rounded-full bg-on-action font-heading font-extrabold text-action"
          >
            {props.letters}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-heading text-[17px] font-extrabold">{props.name}</p>
            <p className="flex items-center gap-1.5 text-[13px] leading-[18px] before:size-2 before:rounded-full before:bg-current">
              {words.instant}
            </p>
          </div>
          <X aria-hidden className="m-3 shrink-0" />
        </div>
        <div className="flex flex-col items-start border-b border-border bg-bg p-4">
          {props.children}
        </div>
        <div aria-hidden className={`${around} flex gap-2 px-3 pt-3 pb-2`}>
          <p className="flex h-12 flex-1 items-center rounded-xl border border-border-strong bg-bg px-4 text-body text-ink-muted">
            {words.yourQuestion}
          </p>
          <span className="grid size-12 place-items-center rounded-full border border-border bg-surface-sunken text-ink-muted">
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="size-6 fill-none stroke-current stroke-2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 12 20 4l-6 16-3-7zM11 13l9-9" />
            </svg>
          </span>
        </div>
        <p className={`${around} px-4 pb-2.5 text-center text-[12px] leading-4 text-ink-muted`}>
          {words.aiNote}
        </p>
      </div>
      <figcaption className="mt-3 text-center text-small text-ink-muted">
        {props.caption}
      </figcaption>
    </figure>
  );
}

const time = "chat-in mt-1.5 text-[12px] leading-4 text-ink-muted";

/** When it appears, in milliseconds after the page. */
const from = (start: number) => ({ "--at": `${start}ms` }) as CSSProperties;

type Message = { at?: string; start?: number; children: ReactNode };

const Visitor = ({ at, start, children }: Message) => (
  <>
    <p
      className={`${start ? "chat-in " : ""}mt-2.5 max-w-[82%] self-end rounded-lg rounded-br-[6px] border border-border bg-action px-3.5 py-2.5 text-on-action first:mt-0`}
      style={start ? from(start) : undefined}
    >
      <span className="sr-only">Visitor: </span>
      {children}
    </p>
    {at && start && (
      <p className={`${time} self-end`} style={from(start)}>
        {at}
      </p>
    )}
  </>
);

const Bot = ({ at, start, children }: Message) => (
  <>
    <div className="relative mt-2.5 max-w-[82%]">
      <p
        className={`${start ? "chat-in " : ""}rounded-lg rounded-bl-[6px] border border-border bg-surface px-3.5 py-2.5`}
        style={start ? from(start) : undefined}
      >
        <span className="sr-only">Bot: </span>
        {children}
      </p>
      {start && (
        <span
          aria-hidden
          className="chat-typing absolute top-0 left-0 gap-1 rounded-lg rounded-bl-[6px] border border-border bg-surface px-3.5 py-4"
          style={from(start - 900)}
        >
          {[1, 2, 3].map((dot) => (
            <i key={dot} className="size-1.5 rounded-full bg-ink-muted" />
          ))}
        </span>
      )}
    </div>
    {at && start && (
      <p className={time} style={from(start)}>
        {at}
      </p>
    )}
  </>
);
