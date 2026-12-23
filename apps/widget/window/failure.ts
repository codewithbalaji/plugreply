import type { ErrorCode } from "@plugreply/shared/errors";

/** Our server said no, and why. Anything else that is thrown means: the connection broke. */
export class Failure extends Error {
  constructor(
    readonly code: ErrorCode,
    message = "",
    readonly retryAfter?: number,
  ) {
    super(message);
  }
}
