import * as z from "zod"; // this way the build leaves out zod's translations, half of the chat worker
import type { ApiError } from "../errors";
import { limits } from "../limits";
import type { BotLook } from "./bot-settings";

/** Without what the database refuses: some control signs and half an emoji. Line ends and tabs stay. */
const clean = (text: string) => text.replace(/[^\P{Cc}\n\t]|\p{Cs}/gu, " ").trim();

/** The bot's key in the website's code. */
export const publicKey = z.string().regex(/^pk_[0-9a-f]{36}$/);

/** GET /api/v1/config/:publicKey. Everybody can read it, so no phone number or email. */
export type BotConfig = {
  publicKey: string;
  name: string;
  storeName: string;
  /** auto: the visitor's language. The plan decides. */
  language: "en" | "auto";
  look: Pick<BotLook, "color" | "position" | "logoUrl" | "buttonText" | "theme" | "design">;
  welcome: string;
  suggestedQuestions: string[];
  showPoweredBy: boolean;
  turnstileSiteKey: string;
  /** learning: the button shows, but answers may be thin. */
  status: "ready" | "learning";
};

/** POST /api/v1/session */
export const sessionRequest = z
  .strictObject({
    publicKey,
    /** The website around the window, as the browser says it: https://yourshop.in */
    origin: z
      .url({ protocol: /^https?$/ })
      .max(300)
      .refine((url) => URL.parse(url)?.origin === url),
    /** What comes after ? can hold a name or an email, so it stops here. */
    pageUrl: z
      .string()
      .transform((url) => clean(url.replace(/[?#].*$/s, "").slice(0, limits.pageUrl)))
      .pipe(z.url({ protocol: /^https?$/ })),
    /** A random number that the window keeps in the browser. */
    visitorId: z.uuid(),
    /** Left out only in a try-out: there the owner's sign-in takes its place. */
    turnstileToken: z.string().min(1).max(2048).optional(),
    /** To go on with a chat of the last 24 hours. */
    conversationId: z.uuid().optional(),
    preview: z.boolean().optional(),
  })
  .refine((body) => body.preview || body.turnstileToken, { path: ["turnstileToken"] });
export type SessionRequest = z.input<typeof sessionRequest>;

/** `title` is what the visitor reads after "From:". `url` is null for a PDF or a typed answer. */
export type AnswerSource = { title: string; url: string | null };

export type ChatMessage = {
  id: string;
  role: "visitor" | "bot";
  text: string;
  sources?: AnswerSource[];
  /** The buttons that came with a fallback. */
  contact?: ContactLinks;
  createdAt: string;
};

export type SessionResponse = {
  /** For 30 minutes, this bot and this chat. */
  token: string;
  expiresAt: string;
  conversationId: string;
  /** Up to the last 30, the oldest first. Empty for a new chat. */
  history: ChatMessage[];
  /** The form for a name and phone. Left out: this chat has none, as in a try-out. */
  leadForm?: LeadForm;
};

export type LeadForm = {
  /** start: at once. after_3: after the 3rd question. when_stuck: with a fallback. */
  when: "start" | "after_3" | "when_stuck";
  /** What the visitor agrees to, for right above the button. It goes back unchanged with the form (schemas/leads). */
  consentText: string;
};

/** POST /api/v1/messages. The worker answers MESSAGE_TOO_LONG when only the length of `text` is wrong. */
export const messageRequest = z.strictObject({
  text: z.string().transform(clean).pipe(z.string().min(1).max(limits.message)),
  /** The window picks it, once per question, so a resend is the same question. */
  clientMessageId: z.uuid(),
});
export type MessageRequest = z.input<typeof messageRequest>;

/** Why the visitor gets the contact buttons in place of an answer. */
export type FallbackReason = "not_found" | "limit_reached" | "ai_unavailable";

/** Links for the buttons, ready to open. Null: no such button. */
export type ContactLinks = { whatsapp: string | null; email: string | null };

/**
 * The answer to POST /api/v1/messages, one event after the other: `event` is the name, `data` is JSON.
 * meta, then delta (one per sentence) and sources, or fallback, then done. error ends it at any point.
 * A fallback can follow a delta: the AI broke off, or a later sentence had a number we can't prove.
 */
export type ChatEvent =
  /** `messageId` is the question's, the same as in the history. */
  | { event: "meta"; data: { messageId: string; conversationId: string } }
  | { event: "delta"; data: { text: string } }
  | { event: "sources"; data: { items: AnswerSource[] } }
  | { event: "fallback"; data: { reason: FallbackReason; text: string; contact: ContactLinks } }
  | { event: "done"; data: { counted: boolean } }
  | { event: "error"; data: ApiError };
