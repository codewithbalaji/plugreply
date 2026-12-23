import { words } from "@plugreply/shared/i18n/en";
import { limits } from "@plugreply/shared/limits";
import { safeColor } from "../color";

/** What the window needs from the bot's config. */
export type Look = {
  name: string;
  color: string;
  welcome: string;
  questions: string[];
  poweredBy: boolean;
};

export type Init = { pageUrl: string; open: boolean; look: Look; accessToken: string | undefined };

type Unknown = Record<string, unknown>;
const object = (value: unknown): Unknown =>
  typeof value === "object" && value !== null ? (value as Unknown) : {};
const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

/** The website's page sends this, not our server: whatever is wrong becomes the ready-made value. */
export function readInit(data: unknown, origin: string): Init | null {
  const message = object(data);
  if (message.type !== "pr:init" || message.v !== 1) return null;
  const config = object(message.config);
  const questions = Array.isArray(config.suggestedQuestions) ? config.suggestedQuestions : [];
  const pageUrl = text(message.pageUrl, limits.pageUrl);
  return {
    pageUrl: pageUrl.startsWith(`${origin}/`) ? pageUrl : `${origin}/`,
    open: message.open === true,
    accessToken: typeof message.accessToken === "string" ? message.accessToken : undefined,
    look: {
      name: text(config.name, limits.botName) || words.chat,
      color: safeColor(object(config.look).color),
      welcome: text(config.welcome, limits.welcome) || words.welcome,
      questions: questions
        .slice(0, limits.suggestions)
        .map((question) => text(question, limits.suggestion))
        .filter(Boolean),
      poweredBy: config.showPoweredBy !== false,
    },
  };
}
