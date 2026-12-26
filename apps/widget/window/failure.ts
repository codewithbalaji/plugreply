import type { ErrorCode } from "@bellreply/shared/errors";

/** Our server said no, and why. Anything else that is thrown means: the connection broke. */
export class Failure extends Error {
  constructor(
    readonly code: ErrorCode,
    message = "",
    readonly retryAfter?: number,
    /** What is wrong in which box of the form. */
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}
