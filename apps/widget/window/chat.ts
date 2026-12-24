import { words } from "@plugreply/shared/i18n/en";
import type {
  ChatMessage,
  MessageRequest,
  SessionRequest,
  SessionResponse,
} from "@plugreply/shared/schemas/chat";
import { readEvents } from "./events";
import { Failure } from "./failure";
import { type Memory, newId, recall, remember } from "./memory";

export type Message = ChatMessage & {
  /** The answer broke off after a sentence was shown. */
  unsure?: boolean;
};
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

/** The worker ends every try within 40 seconds. */
const patience = 50_000;
/** So long the server may still be writing the answer to this question. */
const stillWriting = 60_000;
/** A longer wait than this isn't about an answer that is nearly there. In seconds. */
const shortWait = 10;
const now = () => new Date().toISOString();
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function post(path: string, body: unknown, bearer?: string): Promise<Response> {
  const stop = new AbortController();
  setTimeout(() => stop.abort(), patience);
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
  throw new Failure(error.code, error.message, error.retryAfter);
}

/** One chat of one visitor with one bot. */
export class Chat {
  messages: Message[] = [];
  busy = false;
  /** Nothing of the answer is there yet, or it is asked for again. */
  waiting = false;
  problem: Problem | null = null;
  /** These two can change while the window is open. */
  pageUrl = "";
  accessToken: string | undefined;

  #options: Options;
  #place: string;
  #memory: Memory;
  #pass: Promise<string> | null = null;
  #resumed = false;

  constructor(options: Options) {
    this.#options = options;
    // An owner's try-out never goes on with a real chat.
    this.#place = `plugreply:${options.tryOut ? "try:" : ""}${options.publicKey}`;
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

  /** Gives back the question that the full chat didn't take. */
  newChat(): string {
    const question = this.#lastQuestion();
    this.messages = [];
    this.problem = null;
    this.#pass = null;
    this.#remember(undefined);
    this.#options.changed();
    this.begin();
    return question?.text ?? "";
  }

  #remember(conversationId: string | undefined) {
    this.#memory = { ...this.#memory, conversationId, at: Date.now() };
    if (!this.#options.fresh) remember(this.#place, this.#memory);
  }

  #getPass(): Promise<string> {
    this.#pass ??= this.#start().catch((thrown) => {
      this.#pass = null;
      throw thrown;
    });
    return this.#pass;
  }

  async #start(): Promise<string> {
    const { publicKey, origin, tryOut, humanCheck } = this.#options;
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
    this.#remember(session.conversationId);
    if (!this.#resumed) {
      this.#resumed = true;
      this.messages = [...session.history, ...this.messages];
      this.#options.changed();
    }
    return session.token;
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
    const pass = await this.#getPass();
    const body: MessageRequest = { text: question.text, clientMessageId: question.id };
    const response = await post("/api/v1/messages", body, pass);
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
