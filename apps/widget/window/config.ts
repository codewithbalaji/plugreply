import { type ChatDesign, cut, safeColor, safeDesign, safeTheme } from "@plugreply/shared/color";
import { words } from "@plugreply/shared/i18n/en";
import { firstLetters } from "@plugreply/shared/letters";
import { limits } from "@plugreply/shared/limits";
import { safeLogo } from "@plugreply/shared/logo";

/** What the window needs from the bot's config. */
export type Look = {
  name: string;
  /** The business, for the thanks after the form. */
  business: string;
  /** The first letters of the business, or "". */
  letters: string;
  /** The logo's path on our server. */
  logo: string | null;
  color: string;
  theme: "auto" | "light" | "dark";
  design: ChatDesign;
  welcome: string;
  questions: string[];
  poweredBy: boolean;
};

export type Init = {
  pageUrl: string;
  open: boolean;
  fresh: boolean;
  look: Look;
  accessToken: string | undefined;
};

type Unknown = Record<string, unknown>;
const object = (value: unknown): Unknown =>
  typeof value === "object" && value !== null ? (value as Unknown) : {};
const text = (value: unknown, max: number) =>
  typeof value === "string" ? cut(value.trim(), max) : "";

/** The website's page sends this, not our server: whatever is wrong becomes the ready-made value. */
export function readInit(data: unknown, origin: string): Init | null {
  const message = object(data);
  if (message.type !== "pr:init" || message.v !== 1) return null;
  const config = object(message.config);
  const questions = Array.isArray(config.suggestedQuestions) ? config.suggestedQuestions : [];
  const look = object(config.look);
  const name = text(config.name, limits.botName) || words.chat;
  const business = text(config.storeName, limits.storeName);
  const pageUrl = text(message.pageUrl, limits.pageUrl);
  return {
    pageUrl: pageUrl.startsWith(`${origin}/`) ? pageUrl : `${origin}/`,
    open: message.open === true,
    fresh: message.fresh === true,
    accessToken: typeof message.accessToken === "string" ? message.accessToken : undefined,
    look: {
      name,
      business: business || name,
      letters: firstLetters(business) || firstLetters(name),
      logo: safeLogo(look.logoUrl),
      color: safeColor(look.color),
      theme: safeTheme(look.theme),
      design: safeDesign(look.design),
      welcome: text(config.welcome, limits.welcome) || words.welcome,
      questions: questions
        .slice(0, limits.suggestions)
        .map((question) => text(question, limits.suggestion))
        .filter(Boolean),
      poweredBy: config.showPoweredBy !== false,
    },
  };
}
