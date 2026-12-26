import type { NotesAi } from "@bellreply/ai/find-notes";
import type { LearnAi } from "@bellreply/ai/index";
import type { Files } from "@bellreply/shared/files";
import type { LearnMessage } from "@bellreply/shared/schemas/learning";
import type { VisitorOptions } from "./fetch-page";
import type { Operator } from "./morning";
import type { SendEmail } from "./send-email";
import type { Store } from "./store";

/** Everything outside this Worker, so tests can pass their own. */
export type Deps = {
  store: Store;
  ai: LearnAi & NotesAi;
  files: Pick<Files, "open" | "remove">;
  queue: Pick<Queue<LearnMessage>, "sendBatch">;
  /** Undefined without a key: then emails wait, and learning goes on. */
  sendEmail: SendEmail | undefined;
  /** Who runs BellReply, for the email that the free AI is used up. */
  operator?: Operator;
  visits: Omit<VisitorOptions, "site" | "requests">;
};

/** Trying again later can fix this. */
export class TryAgain extends Error {}
