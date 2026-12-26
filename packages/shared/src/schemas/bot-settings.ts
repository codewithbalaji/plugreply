import * as z from "zod"; // this way the build leaves out zod's translations, half of the chat worker
import { chatDesigns } from "../color";
import { limits } from "../limits";
import { logoPath } from "../logo";
import { savedPhone } from "../phone";

const text = (max: number) =>
  z.string().trim().min(1, "Type something.").max(max, `Use ${max} letters or fewer.`);

/** bots.look, checked before it is saved. Read a saved one with readLook. */
export const botLook = z.object({
  color: z.string().regex(/^#[0-9a-f]{6}$/i, "Choose a colour."),
  /** Its path on the chat server. Null: the first letters of the business. */
  logoUrl: z.string().regex(logoPath).nullable(),
  welcome: text(limits.welcome),
  suggestions: z.array(text(limits.suggestion)).max(limits.suggestions),
  position: z.enum(["right", "left"]),
  /** Null: only the icon. */
  buttonText: text(limits.buttonText).nullable(),
  /** The button and the chat window. auto: like the visitor's phone. */
  theme: z.enum(["auto", "light", "dark"]),
  /** How both are drawn. It is the same chat each time. */
  design: z.enum(chatDesigns),
});
export type BotLook = z.infer<typeof botLook>;

/** bots.name and bots.store_name. The table has the same limits. */
export const botNames = {
  name: text(limits.botName).min(2, "Use 2 letters or more."),
  storeName: text(limits.storeName),
};

/** The colours an owner can tap. Any other one is "My own colour". */
export const lookColors = [
  { name: "Teal", color: "#0F766E" },
  { name: "Green", color: "#15803D" },
  { name: "Blue", color: "#1D4ED8" },
  { name: "Purple", color: "#7E22CE" },
  { name: "Pink", color: "#BE185D" },
  { name: "Red", color: "#B91C1C" },
  { name: "Yellow", color: "#FACC15" },
  { name: "Black", color: "#111827" },
];

export const defaultLook: BotLook = {
  color: "#0F766E",
  logoUrl: null,
  welcome: "Hi! How can I help you?",
  suggestions: ["What do you offer?", "What are your prices?", "How can I contact you?"],
  position: "right",
  buttonText: null,
  theme: "auto",
  design: "classic",
};

/** bots.rules, checked before they are saved. Read saved ones with readRules. */
export const botRules = z.object({
  tone: z.enum(["friendly", "formal"]),
  avoidTopics: z
    .array(text(limits.avoidTopic))
    .max(limits.avoidTopics, `Use ${limits.avoidTopics} topics or fewer.`),
  unknownReply: text(limits.unknownReply),
  /** With + and the country code. */
  whatsappNumber: z
    .string()
    .regex(savedPhone, "Enter all digits. Outside India, start with + and your country code.")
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
