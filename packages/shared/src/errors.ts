import * as z from "zod"; // this way the build leaves out zod's translations, half of the chat worker

// More codes from docs/04 join with the routes that use them.
const statuses = {
  VALIDATION_FAILED: 400,
  UNAUTHORIZED: 401,
  SESSION_EXPIRED: 401,
  FORBIDDEN: 403,
  NOT_CONFIRMED: 403,
  DOMAIN_NOT_ALLOWED: 403,
  CANT_BUY_YET: 403,
  ACCOUNT_DELETED: 403,
  WAITING: 403,
  TURNSTILE_FAILED: 403,
  NOT_FOUND: 404,
  BOT_NOT_FOUND: 404,
  LIMIT_REACHED: 409,
  JOB_RUNNING: 409,
  HAS_PAGES: 409,
  HAS_PLAN: 409,
  PLAN_CLOSED: 409,
  TOO_LATE: 409,
  CHAT_TOO_LONG: 409,
  MESSAGE_TOO_LONG: 413,
  TOO_SOON: 429,
  RATE_LIMITED: 429,
  INTERNAL: 500,
  PAYMENTS_DOWN: 502,
};
export type ErrorCode = keyof typeof statuses;
export type ApiError = {
  error: {
    code: ErrorCode;
    message: string;
    /** Seconds to wait, with RATE_LIMITED. */
    retryAfter?: number;
    fields?: Record<string, string>;
  };
};

/** An error whose message is plain English and safe to show. */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly fields?: Record<string, string>,
    readonly retryAfter?: number,
  ) {
    super(message);
  }
}

/** Turns anything thrown into the one error shape. Unknown errors show nothing about what went wrong. */
export function errorResponse(thrown: unknown): Response {
  let error = new AppError("INTERNAL", "Something went wrong. Please try again.");
  if (thrown instanceof AppError) error = thrown;
  if (thrown instanceof z.ZodError) {
    const fields = Object.fromEntries(thrown.issues.map((i) => [i.path.join("."), i.message]));
    error = new AppError("VALIDATION_FAILED", thrown.issues[0]?.message ?? "", fields);
  }
  const { code, message, fields, retryAfter } = error;
  return Response.json({ error: { code, message, retryAfter, fields } } satisfies ApiError, {
    status: statuses[code],
  });
}
