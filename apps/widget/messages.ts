import type { BotConfig } from "@bellreply/shared/schemas/chat";

/** What the chat window tells the page around it. */
export type FromWindow =
  /** The window is ready. */
  | { type: "pr:hello"; v: 1 }
  /** The chat is on screen. Also the answer to pr:ping: the window still lives. */
  | { type: "pr:ready"; v: 1 }
  /** The visitor closed the chat. */
  | { type: "pr:resize"; v: 1; state: "closed" }
  /**
   * Only in a try-out, and only to our dashboard, at each change. `busy`: an answer is on its way. `question`: the last
   * one, once its answer is there.
   */
  | { type: "pr:chat"; v: 1; busy: boolean; question: string | null };

/** What the page tells the window: after pr:hello, and each time the chat opens again. */
export type Init = {
  type: "pr:init";
  v: 1;
  /** The website's page, without what comes after ? or #. */
  pageUrl: string;
  /** The visitor opened the chat, so the cursor goes there. False: it opened by itself. */
  open: boolean;
  config: BotConfig;
  /** Only in a try-out: begin a new chat, and don't remember it. For the preview of a look. */
  fresh?: boolean;
  /** Only in a try-out inside the dashboard: the owner's sign-in. */
  accessToken?: string;
};

/** Our dashboard asks a question in the owner's try-out. On a website it does nothing. `fresh`: in a new chat. */
export type Ask = { type: "pr:ask"; v: 1; text: string; fresh: boolean };

export type ToWindow =
  | Init
  /** While the chat is open: are you there? The answer is pr:ready. */
  | { type: "pr:ping"; v: 1 }
  | Ask;
