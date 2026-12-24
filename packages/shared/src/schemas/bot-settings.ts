import * as z from "zod"; // this way the build leaves out zod's translations, half of the chat worker
import { limits } from "../limits";

const text = (max: number) =>
  z.string().trim().min(1, "Type something.").max(max, `Use ${max} letters or fewer.`);

/** bots.look, checked before it is saved. Read a saved one with readLook. */
export const botLook = z.object({
  color: z.string().regex(/^#[0-9a-f]{6}$/i, "Choose a colour."),
  /** The logo comes in phase 4. Until then there is no address that could be right. */
  logoUrl: z.null(),
  welcome: text(limits.welcome),
  suggestions: z.array(text(limits.suggestion)).max(limits.suggestions),
  position: z.enum(["right", "left"]),
  /** Null: only the icon. */
  buttonText: text(limits.buttonText).nullable(),
  /** The button and the chat window. auto: like the visitor's phone. */
  theme: z.enum(["auto", "light", "dark"]),
});
export type BotLook = z.infer<typeof botLook>;

export const defaultLook: BotLook = {
  color: "#0F766E",
  logoUrl: null,
  welcome: "Hi! How can I help you?",
  suggestions: ["What do you offer?", "What are your prices?", "How can I contact you?"],
  position: "right",
  buttonText: null,
  theme: "auto",
};

/** bots.rules, checked before they are saved. Read saved ones with readRules. */
export const botRules = z.object({
  tone: z.enum(["friendly", "formal"]),
  avoidTopics: z
    .array(text(limits.avoidTopic))
    .max(limits.avoidTopics, `Use ${limits.avoidTopics} topics or fewer.`),
  unknownReply: text(limits.unknownReply),
  /** +91 and the 10 digits. */
  whatsappNumber: z
    .string()
    .regex(/^\+91[6-9]\d{9}$/, "Enter all 10 digits of your number.")
    .nullable(),
  /** Never the sign-in email by itself: visitors see it. */
  contactEmail: z.email("Enter an email like name@yourbusiness.in").max(254).nullable(),
  leaveMessage: z.boolean(),
  leadMode: z.enum(["off", "start", "after_3", "when_stuck"]),
  leadRequired: z.boolean(),
});
export type BotRules = z.infer<typeof botRules>;

export const defaultRules: BotRules = {
  tone: "friendly",
  avoidTopics: [],
  unknownReply: "I'm not sure about that. You can ask us directly.",
  whatsappNumber: null,
  contactEmail: null,
  leaveMessage: true,
  leadMode: "when_stuck",
  leadRequired: false,
};

/** Owners save these straight from the browser. So a value that is missing or wrong becomes the ready-made one. */
function read<T extends object>(schema: z.ZodType<T>, defaults: T, saved: unknown): T {
  const values = { ...defaults, ...(typeof saved === "object" ? saved : null) };
  const wrong = schema.safeParse(values).error?.issues.map((issue) => issue.path[0]) ?? [];
  const right = Object.entries(values).filter(([field]) => !wrong.includes(field));
  return schema.parse({ ...defaults, ...Object.fromEntries(right) });
}
export const readLook = (saved: unknown): BotLook => read(botLook, defaultLook, saved);
export const readRules = (saved: unknown): BotRules => read(botRules, defaultRules, saved);
