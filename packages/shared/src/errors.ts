import { z } from "zod";

// More codes from docs/04 join with the routes that use them.
const statuses = {
  VALIDATION_FAILED: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_CONFIRMED: 403,
  NOT_FOUND: 404,
  LIMIT_REACHED: 409,
  JOB_RUNNING: 409,
  HAS_PAGES: 409,
  TOO_SOON: 429,
  INTERNAL: 500,
};
export type ErrorCode = keyof typeof statuses;
export type ApiError = {
  error: { code: ErrorCode; message: string; fields?: Record<string, string> };
};

/** An error whose message is plain English and safe to show. */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly fields?: Record<string, string>,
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
  const { code, message, fields } = error;
  return Response.json({ error: { code, message, fields } } satisfies ApiError, {
    status: statuses[code],
  });
}
