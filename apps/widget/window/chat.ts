import { words } from "@bellreply/shared/i18n/en";
import type {
  ChatMessage,
  LeadForm,
  MessageRequest,
  SessionRequest,
  SessionResponse,
} from "@bellreply/shared/schemas/chat";
import type { LeadRequest } from "@bellreply/shared/schemas/leads";
import { readEvents } from "./events";
import { Failure } from "./failure";
import { type Memory, newId, recall, remember } from "./memory";

export type Message = ChatMessage & {
  /** The answer broke off after a sentence was shown. */
  unsure?: boolean;
};
/** The boxes of the form as they are typed. Only in this window and in the request, never kept. */
export type Details = { name: string; phone: string; email: string };
/** What is wrong with a box, or with sending. */
export type Wrong = Partial<Details> & { sending?: string; offline?: boolean };
export type Problem = { text: string; next?: "again" | "newChat" };

type Options = {
  publicKey: string;
  origin: string;
  /** An owner tries the bot in the dashboard. The sign-in takes the place of the human check. */
  tryOut: boolean;
  /** Neither goes on with an earlier chat nor is remembered: the preview always begins with the welcome. */
  fresh: boolean;
  humanCheck: () => Promise<string>;
  changed: () => void;
};

/** What our server gave us. It takes the form only with the sentence that came with the same pass. */
type Pass = { token: string; form: LeadForm | null };

/** The worker ends every try within 40 seconds. */
const patience = 50_000;
/** For the form, a new pass included. The visitor sees "Sending…", and after that can press again. */
const formPatience = 20_000;
/** So long the server may still be writing the answer to this question. */
const stillWriting = 60_000;
/** A longer wait than this isn't about an answer that is nearly there. In seconds. */
const shortWait = 10;
const now = () => new Date().toISOString();
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function post(
  path: string,
  body: unknown,
  bearer?: string,
  longest = patience,
): Promise<Response> {
  const stop = new AbortController();
  setTimeout(() => stop.abort(), longest);
  const response = await fetch(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(bearer && { authorization: `Bearer ${bearer}` }),
    },
    body: JSON.stringify(body),
    signal: stop.signal,
  });
  if (response.ok) return response;
  const { error } = await response.json();
  throw new Failure(error.code, error.message, error.retryAfter, error.fields);
}

/** One chat of one visitor with one bot. */
export class Chat {
  messages: Message[] = [];
  busy = false;
  /** Nothing of the answer is there yet, or it is asked for again. */
  waiting = false;
  problem: Problem | null = null;
  /** The visitor's details are saved. The thanks stay until the window is loaded again. */
  sent = false;
  /** These two can change while the window is open. */
  pageUrl = "";
  accessToken: string | undefined;

  #options: Options;
  #place: string;
  #memory: Memory;
  #pass: Promise<Pass> | null = null;
  #resumed = false;
  /** The one on screen, as this chat began with it: the owner's change counts for the next. Undefined: no pass yet. */
  #form: LeadForm | null | undefined;
  /** Goes up with each new chat, so what was asked for the one before doesn't count for this one. */
  #chat = 0;

  constructor(options: Options) {
    this.#options = options;
    // An owner's try-out never goes on with a real chat.
    this.#place = `bellreply:${options.tryOut ? "try:" : ""}${options.publicKey}`;
    this.#memory = options.fresh ? { visitorId: newId() } : recall(this.#place);
  }

  /** Gets the pass before the first question, so that one is answered sooner. */
  async begin() {
    try {
      await this.#getPass();
    } catch (thrown) {
      // A broken connection isn't worth a word yet: the first question tries again.
      if (!(thrown instanceof Failure) || this.busy) return;
      this.problem = problem(thrown);
      this.#options.changed();
    }
  }

  ask(text: string) {
    const question: Message = { id: newId(), role: "visitor", text, createdAt: now() };
    this.messages = [...this.messages, question];
    return this.#deliver(question);
  }

  /** The last question, or the start of the chat when nothing was asked yet. */
  tryAgain() {
    const question = this.#lastQuestion();
    if (question) return this.#deliver(question);
    this.problem = null;
    this.#options.changed();
    return this.begin();
  }

  #lastQuestion() {
    return this.messages.filter(({ role }) => role === "visitor").pop();
  }

  /** What the visitor agrees to by sending the form. */
  get consentText() {
    return this.#form?.consentText ?? "";
  }

  /** The form stands under this message, "" is the welcome. Null: there is no form now. */
  get formUnder(): string | null {
    if (!this.#form || this.#memory.noForm) return null;
    const { when } = this.#form;
    if (when === "start") return "";
    const questions = this.messages.filter(({ role }) => role === "visitor");
    const [last] = questions.slice(-1);
    // Not under an answer that is still coming.
    const ready =
      this.busy && last ? this.messages.slice(0, this.messages.indexOf(last)) : this.messages;
    if (when === "when_stuck") return ready.filter(({ contact }) => contact).pop()?.id ?? null;
    const third = questions[2];
    if (when !== "after_3" || !third) return null;
    const after = ready.slice(this.messages.indexOf(third));
    return after.find(({ role }) => role === "bot")?.id ?? null;
  }

  skipForm() {
    this.#noForm();
    this.#options.changed();
  }

  /** Gives back what is wrong, or null when the details are saved. The chat goes on meanwhile. */
  async sendForm({ name, phone, email }: Details): Promise<Wrong | null> {
    const form = this.#form;
    if (!form) return null;
    // The sentence that stood above the button when it was pressed.
    const { consentText } = form;
    const body: LeadRequest = { name, phone, email, consentText, consent: true };
    const end = Date.now() + formPatience;
    const tooLate = wait(formPatience).then(() => Promise.reject(new Error("No answer.")));
    tooLate.catch(() => {}); // when nobody waits for it any more
    for (let again = false; ; again = true) {
      if (!navigator.onLine) return { offline: true };
      const pass = this.#getPass();
      try {
        const { token, form: offered } = await Promise.race([pass, tooLate]);
        // A new pass, also one that a question got: the owner can have turned the form off or changed the name.
        if (!offered) return { sending: words.detailsLater };
        if (offered.consentText !== consentText) {
          // Nobody agreed to this one yet.
          if (this.#form === form) this.#form = { ...form, consentText: offered.consentText };
          this.#options.changed();
          return { sending: words.readAgain };
        }
        await post("/api/v1/leads", body, token, end - Date.now());
        break;
      } catch (thrown) {
        const failure = thrown instanceof Failure ? thrown : null;
        if (failure?.code !== "SESSION_EXPIRED" || again) return wrong(failure);
        // The visitor began a new chat. Its pass would save the details there.
        if (this.#form !== form) return null;
        // A question can have got a new one meanwhile.
        if (this.#pass === pass) this.#pass = null;
      }
    }
    // A new chat has its own form.
    if (this.#form === form) {
      this.sent = true;
      this.skipForm();
    }
    return null;
  }

  /** Gives back the question that the full chat didn't take. */
  newChat(): string {
    const question = this.#lastQuestion();
    this.messages = [];
    this.problem = null;
    this.#pass = null;
    this.#chat++;
    this.#form = undefined;
    this.sent = false;
    this.#memory.noForm = undefined;
    this.#remember(undefined);
    this.#options.changed();
    this.begin();
    return question?.text ?? "";
  }

  #noForm() {
    this.#memory.noForm = true;
    this.#remember(this.#memory.conversationId);
  }

  #remember(conversationId: string | undefined) {
    // Perhaps the form was skipped or sent in another tab, where the same chat is open.
    const saved = this.#options.fresh ? null : recall(this.#place);
    const elsewhere = conversationId && saved?.conversationId === conversationId && saved.noForm;
    const noForm = this.#memory.noForm || elsewhere || undefined;
    this.#memory = { ...this.#memory, conversationId, at: Date.now(), noForm };
    if (!this.#options.fresh) remember(this.#place, this.#memory);
  }

  #getPass(): Promise<Pass> {
    this.#pass ??= this.#start().catch((thrown) => {
      this.#pass = null;
      throw thrown;
    });
    return this.#pass;
  }

  async #start(): Promise<Pass> {
    const { publicKey, origin, tryOut, humanCheck } = this.#options;
    const chat = this.#chat;
    const body: SessionRequest = {
      publicKey,
      origin,
      pageUrl: this.pageUrl,
      visitorId: this.#memory.visitorId,
      conversationId: this.#memory.conversationId,
      ...(tryOut ? { preview: true } : { turnstileToken: await humanCheck() }),
    };
    // On a website, a sign-in that the page sent is never used.
    const bearer = tryOut ? this.accessToken : undefined;
    const response = await post("/api/v1/session", body, bearer).catch((thrown) => {
      // Too many new chats from one address. This visitor did nothing too fast.
      const crowded = thrown instanceof Failure && thrown.code === "RATE_LIMITED";
      throw crowded ? new Failure("INTERNAL", words.busy) : thrown;
    });
    const session: SessionResponse = await response.json();
    const form = (!tryOut && session.leadForm) || null;
    if (chat !== this.#chat) return { token: session.token, form };
    // The server began a new chat in place of the one we remembered: it has its own form.
    if (session.conversationId !== this.#memory.conversationId) this.#memory.noForm = undefined;
    this.#remember(session.conversationId);
    const before = this.#form;
    if (before === undefined) this.#form = form;
    if (!this.#resumed) {
      this.#resumed = true;
      this.messages = [...session.history, ...this.messages];
      this.#options.changed();
    } else if (before === undefined) this.#options.changed();
    return { token: session.token, form };
  }

  /** Until it is answered, or until there is something to tell the visitor. */
  async #deliver(question: Message) {
    this.busy = true;
    this.problem = null;
    const tried = new Set<string>();
    let stopWaiting = 0;
    for (;;) {
      this.waiting = true;
      this.#options.changed();
      if (!navigator.onLine) {
        await new Promise((back) => window.addEventListener("online", back, { once: true }));
      }
      try {
        await this.#answer(question);
        break;
      } catch (thrown) {
        // The same question goes again once, with the same id, so it is never answered or counted twice.
        let failure = thrown instanceof Failure ? thrown : null;
        const why = failure?.code ?? "BROKEN";
        const pause = failure?.retryAfter ?? 60;
        if (why === "RATE_LIMITED" && pause <= shortWait) {
          // Not too fast: the server is still busy with an earlier try of this question.
          stopWaiting ||= Date.now() + stillWriting;
          if (Date.now() < stopWaiting) {
            await wait(Math.max(pause, 1) * 1000);
            continue;
          }
          failure = null;
        }
        if (why === "SESSION_EXPIRED") this.#pass = null;
        if ((why === "SESSION_EXPIRED" || why === "BROKEN") && !tried.has(why)) {
          tried.add(why);
          if (why === "BROKEN") {
            this.waiting = true;
            this.#options.changed();
            await wait(1000);
          }
          continue;
        }
        this.problem = problem(failure);
        break;
      }
    }
    this.busy = false;
    this.waiting = false;
    this.#options.changed();
  }

  async #answer(question: Message) {
    const { token } = await this.#getPass();
    const body: MessageRequest = { text: question.text, clientMessageId: question.id };
    const response = await post("/api/v1/messages", body, token);
    if (!response.body) throw new Error("No answer.");

    let answer: Message = { id: `${question.id}:answer`, role: "bot", text: "", createdAt: "" };
    // The first piece takes the place of what an earlier try showed.
    const show = (more: Partial<Message>) => {
      answer = { ...answer, ...more, createdAt: answer.createdAt || now() };
      this.waiting = false;
      this.messages = [...this.messages.filter(({ id }) => id !== answer.id), answer];
      this.#options.changed();
    };
    for await (const { event, data } of readEvents(response.body)) {
      if (event === "delta") show({ text: answer.text + data.text });
      if (event === "sources") show({ sources: data.items });
      if (event === "fallback") {
        if (answer.text) show({ contact: data.contact, unsure: true });
        else show({ contact: data.contact, text: data.text || words.cannotAnswer });
      }
      if (event === "error") {
        throw new Failure(data.error.code, data.error.message, data.error.retryAfter);
      }
      if (event === "done") {
        if (!answer.text) show({ text: words.cannotAnswer });
        this.#remember(this.#memory.conversationId);
        return;
      }
    }
    throw new Error("The answer broke off.");
  }
}

function wrong(failure: Failure | null): Wrong {
  const { name, phone, email } = failure?.fields ?? {};
  if (name || phone || email) return { name, phone, email };
  switch (failure?.code) {
    case "TOO_SOON":
      return { sending: words.detailsLater };
    case "RATE_LIMITED":
      return { sending: words.tooFast };
    case "BOT_NOT_FOUND":
    case "DOMAIN_NOT_ALLOWED":
      return { sending: words.notOpen };
    default:
      return { sending: words.detailsNotSent };
  }
}

function problem(failure: Failure | null): Problem {
  switch (failure?.code) {
    case "CHAT_TOO_LONG":
      return { text: words.chatFull, next: "newChat" };
    case "RATE_LIMITED":
      return { text: words.tooFast, next: "again" };
    case "TURNSTILE_FAILED":
      return { text: words.notStarted, next: "again" };
    case "BOT_NOT_FOUND":
    case "DOMAIN_NOT_ALLOWED":
      return { text: words.notOpen };
    default:
      // Our server's own words are plain and safe to show.
      return { text: failure?.message || words.failed, next: "again" };
  }
}
