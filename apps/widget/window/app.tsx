import { words } from "@bellreply/shared/i18n/en";
import { limits } from "@bellreply/shared/limits";
import type { AnswerSource, ContactLinks } from "@bellreply/shared/schemas/chat";
import type { Ref } from "preact";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Chat, Message } from "./chat";
import type { Look } from "./config";
import { LeadForm } from "./lead-form";
import { Link, RichText, safeUrl } from "./rich-text";
import { timeOf } from "./time";

/** The counter shows from the first one. A screen reader says it only when the visitor passes one of them. */
const steps = [100, 50, 10];
/** So wide and high may the letters in the round mark be. The mark is 40 px. */
const room = 32;
/** So far from the end of the chat, in pixels, still counts as reading the end. */
const near = 80;
/** So much of the form shows at least, when the answer above it is long. */
const peek = 120;

/** So a screen reader takes the right voice. Marathi and Nepali have the same letters as Hindi. */
const langOf = (text: string) =>
  /[\u0900-\u097f]/.test(text) ? "hi" : /[\u0b80-\u0bff]/.test(text) ? "ta" : undefined;

/** While a Hindi or Tamil keyboard puts a letter together, Enter and Escape belong to it. Safari says 229. */
export const composing = (event: KeyboardEvent) => event.isComposing || event.keyCode === 229;

function Icon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

/** Only when the answer takes longer than a moment. */
function Dots() {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), 300);
    return () => clearTimeout(timer);
  }, []);
  if (!late) return null;
  return (
    <div class="bot dots" role="img" aria-label={words.writing}>
      <i />
      <i />
      <i />
    </div>
  );
}

function Sources({ items }: { items: AnswerSource[] }) {
  return (
    <ul class="sources">
      {items.slice(0, 3).map(({ title, url }) => (
        <li>
          {words.from} {url && safeUrl(url) ? <Link href={url}>{title}</Link> : title}
        </li>
      ))}
    </ul>
  );
}

function Contact({ whatsapp, email }: ContactLinks) {
  return (
    <div class="contact">
      {whatsapp?.startsWith("https://wa.me/") && (
        <Link href={whatsapp} class="pill whatsapp">
          {words.whatsapp}
        </Link>
      )}
      {email?.startsWith("mailto:") && (
        <Link href={email} class="pill">
          {words.email}
        </Link>
      )}
    </div>
  );
}

/**
 * The logo. Until it is there, or when it can't come, the first letters of the business, or the chat icon. Letters
 * wider than the mark get smaller, never cut.
 */
function Mark({ letters, logo }: { letters: string; logo: string | null }) {
  const [loaded, setLoaded] = useState<string | null>(null);
  const inside = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const span = inside.current as HTMLSpanElement;
    // Also when the visitor's phone makes all text bigger. A scale doesn't change this size, so it isn't a circle.
    const seen = new ResizeObserver(() => {
      const size = Math.max(span.offsetWidth, span.offsetHeight);
      span.style.transform = `scale(${Math.min(1, room / size)})`;
    });
    seen.observe(span);
    return () => seen.disconnect();
  }, []);
  return (
    <span class={logo && loaded === logo ? "mark logo" : "mark"} aria-hidden="true">
      <span ref={inside}>
        {letters || <Icon path="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12z" />}
      </span>
      {logo && <img key={logo} src={logo} alt="" onLoad={() => setLoaded(logo)} />}
    </span>
  );
}

/** Not said by itself: a screen reader would read a time after every message. Whoever goes there hears it. */
function Time({ at }: { at: string }) {
  // Worked out once, and again on another day: it takes long, and each key that is pressed comes here.
  const time = useMemo(() => timeOf(at), [at, new Date().toDateString()]);
  if (!time) return null;
  return (
    <time dateTime={at} aria-live="off">
      {time}
    </time>
  );
}

function Bubble({ message, ownHost }: { message: Message; ownHost: string }) {
  const { role, text, sources, contact, unsure, createdAt } = message;
  if (role === "visitor") {
    return (
      <>
        <div class="visitor" dir="auto" lang={langOf(text)}>
          {text}
        </div>
        <Time at={createdAt} />
      </>
    );
  }
  return (
    <>
      <div class="bot" dir="auto" lang={langOf(text)}>
        <RichText text={text} ownHost={ownHost} />
      </div>
      <Time at={createdAt} />
      {!!sources?.length && <Sources items={sources} />}
      {unsure && <div class="bot">{words.checkWithUs}</div>}
      {contact && <Contact {...contact} />}
    </>
  );
}

type Props = {
  look: Look;
  chat: Chat;
  ownHost: string;
  offline: boolean;
  /** Goes up each time the visitor opens the chat. */
  opens: number;
  /** None in a try-out: there is nothing to close. */
  close: (() => void) | null;
  /** Our privacy page, on the dashboard. */
  privacy: string;
  humanBox: Ref<HTMLDivElement>;
};

export function App({ look, chat, ownHost, offline, opens, close, privacy, humanBox }: Props) {
  const [draft, setDraft] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  /** The form, and then the thanks. */
  const card = useRef<HTMLDivElement>(null);
  const cardUnder = useRef<string | null>(null);
  /** Does the visitor read the end of the chat? Undefined until something was shown there. */
  const atEnd = useRef<boolean | undefined>(undefined);
  const lastAsked = useRef<string | undefined>(undefined);
  const { messages, busy, waiting, problem } = chat;
  const full = problem?.next === "newChat";
  const text = draft.trim();
  const left = limits.message - text.length;
  const step = left < 0 ? -1 : steps.filter((letters) => left <= letters).length;
  const count =
    left < 0
      ? words.tooLong.replace("{n}", String(-left))
      : step
        ? words.lettersLeft.replace("{n}", String(left))
        : "";
  // Said once for each step, not at every key.
  const spoken = useMemo(() => count, [step]);

  // The thanks take the form's place. And it doesn't move away while the visitor fills it in.
  const under = chat.formUnder;
  const writing = card.current?.contains(document.activeElement);
  if (!chat.sent && !(writing && under !== null)) cardUnder.current = under;

  /** On a phone the cursor would bring up the keyboard, over the welcome words. */
  function focus() {
    (matchMedia("(pointer:coarse)").matches ? title : input).current?.focus();
  }
  useEffect(() => {
    if (opens) focus();
  }, [opens]);

  /** Nothing moves under the finger of someone who fills in the form. */
  const inForm = () => card.current?.contains(document.activeElement);
  function noteEnd() {
    const box = log.current as HTMLDivElement;
    atEnd.current = box.scrollHeight - box.scrollTop - box.clientHeight < near;
  }
  useLayoutEffect(() => {
    const box = log.current as HTMLDivElement;
    // The phone's keyboard takes half of the window. Whoever was at the end stays there.
    const seen = new ResizeObserver(() => {
      if (atEnd.current && !inForm()) box.scrollTop = box.scrollHeight;
    });
    seen.observe(box);
    return () => seen.disconnect();
  }, []);

  useLayoutEffect(() => {
    // In a browser without field-sizing the box doesn't grow by itself. window.css says how high it may get.
    const box = input.current as HTMLTextAreaElement;
    if (globalThis.CSS?.supports("field-sizing", "content")) return;
    box.style.height = "auto";
    box.style.height = `${box.scrollHeight + box.offsetHeight - box.clientHeight}px`;
  }, [draft]);

  const asked = [...messages].reverse().find(({ role }) => role === "visitor")?.id;
  useLayoutEffect(() => {
    // With only the welcome and the questions there, the start is what matters.
    if (!messages.length && !problem && !offline) return;
    const box = log.current as HTMLDivElement;
    if (inForm()) return;
    // Nor away from what somebody reads further up. Their own new question always shows.
    if (atEnd.current === false && asked === lastAsked.current) return;
    lastAsked.current = asked;
    const end = box.scrollHeight;
    if (!cardUnder.current || cardUnder.current !== messages[messages.length - 1]?.id || problem) {
      box.scrollTop = end;
      atEnd.current = true;
      return;
    }
    // The form came with the answer. It never pushes the answer out of sight: that begins under the last question.
    const from = box.getBoundingClientRect().top - box.scrollTop;
    const questions = box.querySelectorAll(".visitor");
    const answer = (questions[questions.length - 1]?.getBoundingClientRect().bottom ?? from) - from;
    const form = (card.current?.getBoundingClientRect().top ?? from) - from;
    box.scrollTop = Math.min(end, Math.max(answer, form - box.clientHeight + peek));
    noteEnd();
  }, [messages, waiting, problem, offline, cardUnder.current]);

  useLayoutEffect(() => {
    if (!chat.sent || !log.current || !card.current) return;
    // The form was much higher than the thanks, and they stand where it began. Whoever types a question by now is
    // further down, at a newer answer.
    const above =
      log.current.getBoundingClientRect().top - card.current.getBoundingClientRect().top;
    if (above > 0 && document.activeElement !== input.current) log.current.scrollTop -= above + 16;
    // The button that was pressed is gone, and the cursor with it.
    if (document.activeElement === document.body && document.hasFocus()) focus();
  }, [chat.sent]);

  function send() {
    if (!text || left < 0 || busy || full) return;
    setDraft("");
    chat.ask(text);
    input.current?.focus();
  }

  const rows = messages.map((message) => (
    <Bubble key={message.id} message={message} ownHost={ownHost} />
  ));
  const place = cardUnder.current;
  const at = place === "" ? 0 : messages.findIndex(({ id }) => id === place) + 1;
  if (place === "" || at) {
    rows.splice(
      at,
      0,
      <div key="form" class="card" ref={card}>
        {chat.sent ? (
          // As a function: a business can have $& in its name.
          <div class="bot">{words.thanks.replace("{business}", () => look.business)}</div>
        ) : (
          <LeadForm
            consentText={chat.consentText}
            offline={offline}
            send={(details) => chat.sendForm(details)}
            skip={() => {
              chat.skipForm();
              focus();
            }}
          />
        )}
      </div>,
    );
  }

  return (
    <main>
      <header>
        <Mark letters={look.letters} logo={look.logo} />
        <div class="title">
          <h1 ref={title} tabIndex={-1}>
            {look.name}
          </h1>
          {!problem && !offline && <p class="status">{words.instant}</p>}
        </div>
        {close && (
          <button type="button" class="close" aria-label={words.closeChat} onClick={close}>
            <Icon path="M6 6l12 12M18 6 6 18" />
          </button>
        )}
      </header>

      <div
        class="log"
        role="log"
        aria-label={words.messages}
        aria-busy={busy}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: so the keyboard can scroll it
        tabIndex={0}
        ref={log}
        onScroll={noteEnd}
      >
        <div class="bot welcome" dir="auto" lang={langOf(look.welcome)}>
          {look.welcome}
        </div>
        {messages.length === 0 && look.questions.length > 0 && (
          <div class="questions">
            {look.questions.map((question) => (
              <button
                type="button"
                class="pill"
                onClick={() => {
                  chat.ask(question);
                  focus();
                }}
              >
                {question}
              </button>
            ))}
          </div>
        )}
        {rows}
        {waiting && !offline && <Dots />}
        {offline && <p class="problem">{waiting ? words.offlineWaiting : words.offline}</p>}
        {problem && (
          <div class="problem">
            <p>{problem.text}</p>
            {problem.next && (
              <button
                type="button"
                class="pill"
                onClick={() => {
                  if (full) {
                    setDraft(chat.newChat());
                    if (log.current) log.current.scrollTop = 0;
                  } else chat.tryAgain();
                  focus();
                }}
              >
                {full ? words.newChat : words.tryAgain}
              </button>
            )}
          </div>
        )}
      </div>

      <div class="human" ref={humanBox} />

      <form
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <textarea
          ref={input}
          rows={1}
          dir="auto"
          enterkeyhint="send"
          aria-label={words.yourQuestion}
          aria-describedby="count"
          aria-invalid={left < 0}
          placeholder={words.yourQuestion}
          disabled={full}
          value={draft}
          onInput={(event) => setDraft(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || composing(event)) return;
            event.preventDefault();
            send();
          }}
        />
        <button
          type="submit"
          class="send"
          aria-label={words.send}
          disabled={!text || left < 0 || busy || full}
        >
          <Icon path="M4 12 20 4l-6 16-3-7zM11 13l9-9" />
        </button>
      </form>
      <p id="count" class={left < 0 ? "count over" : "count"}>
        {count}
      </p>
      <p class="spoken" role="status">
        {spoken}
      </p>
      <footer>
        <p>
          {words.aiNote}{" "}
          {privacy && (
            <Link href={privacy} class="privacy">
              {words.privacy}
            </Link>
          )}
        </p>
        {look.poweredBy && <p>{words.poweredBy}</p>}
      </footer>
    </main>
  );
}
