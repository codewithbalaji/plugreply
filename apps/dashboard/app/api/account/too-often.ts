import { DbError } from "@plugreply/db/functions";
import { AppError } from "@plugreply/shared/errors";

/** For saveWelcome and setYes: more than 20 changes in 24 hours. */
export function tooOften(error: unknown): never {
  if (!(error instanceof DbError) || error.code !== "TOO_SOON") throw error;
  throw new AppError(
    "TOO_SOON",
    "You've changed this many times today. Please try again tomorrow.",
  );
}
