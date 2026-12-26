import { words } from "@bellreply/shared/i18n/en";
import { consentText } from "@bellreply/shared/schemas/leads";
import { X } from "lucide-react";
import type { ReactNode } from "react";

// Our chat window in the design Classic, drawn as text for the first page. The sizes are those of
// apps/widget/window/window.css: change them together. Nothing in it can be pressed.

const business = "Kaveri Prints";
const pill =
  "inline-flex min-h-12 items-center rounded-xl border-[1.5px] px-3.5 py-2 text-small font-bold";

export function ExampleChat() {
  return (
    <Window caption="An example. The business is made up.">
      <Visitor at="9:41 pm">Are you open on Sunday?</Visitor>
      <Bot at="9:41 pm">Yes, on Sundays we're open from 10&nbsp;am to 2&nbsp;pm.</Bot>
      <p className="mt-2.5 text-small text-ink-muted">
        {words.from} <span className="text-action-text underline">Contact us</span>
      </p>
      <Visitor at="9:42 pm">Can I get a discount for 50 pieces?</Visitor>
      <Bot at="9:42 pm">I'm not sure about that. You can ask us directly.</Bot>
      <p className="mt-2.5 flex flex-wrap gap-2">
        <span className={`${pill} border-whatsapp bg-whatsapp text-on-whatsapp`}>
          {words.whatsapp}
        </span>
        <span className={`${pill} border-border-strong bg-surface`}>{words.email}</span>
      </p>
    </Window>
  );
}

export function ExampleForm() {
  return (
    <Window caption="The same example, a little later.">
      <div className="self-stretch rounded-lg border border-border bg-surface p-3.5">
        <p className="font-bold">{words.wantContact}</p>
        {[words.yourName, words.yourPhone, words.yourEmail].map((label) => (
          <p key={label} className="mt-2.5 text-small">
            {label}
            <span className="mt-0.5 block h-12 rounded-md border border-border-strong" />
          </p>
        ))}
        <p className="mt-2.5 text-[13px] leading-[18px] text-ink-muted">{consentText(business)}</p>
        <p className="mt-2.5 flex flex-wrap gap-2">
          <span className={`${pill} border-border-strong bg-action text-on-action`}>
            {words.sendDetails}
          </span>
          <span className={`${pill} border-border-strong bg-surface`}>{words.skip}</span>
        </p>
      </div>
    </Window>
  );
}

function Window({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <figure className="mx-auto w-full max-w-100">
      <div className="cursor-default overflow-hidden rounded-xl border border-border bg-surface text-[15px] leading-[22px] shadow-lg">
        <div className="flex min-h-18 items-center gap-3 bg-action py-3 pr-2 pl-4 text-on-action">
          <span
            aria-hidden
            className="grid size-10 shrink-0 place-items-center rounded-full bg-on-action font-heading font-extrabold text-action"
          >
            KP
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-heading text-[17px] font-extrabold">{business}</p>
            <p className="flex items-center gap-1.5 text-[13px] leading-[18px] before:size-2 before:rounded-full before:bg-current">
              {words.instant}
            </p>
          </div>
          <X aria-hidden className="m-3 shrink-0" />
        </div>
        <div className="flex flex-col items-start border-b border-border bg-bg p-4">{children}</div>
        <div aria-hidden className="flex gap-2 px-3 pt-3 pb-2">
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
        <p className="px-4 pb-2.5 text-center text-[12px] leading-4 text-ink-muted">
          {words.aiNote}
        </p>
      </div>
      <figcaption className="mt-3 text-center text-small text-ink-muted">{caption}</figcaption>
    </figure>
  );
}

const time = "mt-1.5 text-[12px] leading-4 text-ink-muted";

const Visitor = ({ at, children }: { at: string; children: ReactNode }) => (
  <>
    <p className="mt-2.5 max-w-[82%] self-end rounded-lg rounded-br-[6px] border border-border bg-action px-3.5 py-2.5 text-on-action first:mt-0">
      <span className="sr-only">Visitor: </span>
      {children}
    </p>
    <p className={`${time} self-end`}>{at}</p>
  </>
);

const Bot = ({ at, children }: { at: string; children: ReactNode }) => (
  <>
    <p className="mt-2.5 max-w-[82%] rounded-lg rounded-bl-[6px] border border-border bg-surface px-3.5 py-2.5">
      <span className="sr-only">Bot: </span>
      {children}
    </p>
    <p className={time}>{at}</p>
  </>
);
