import { limits } from "@bellreply/shared/limits";

/**
 * Whether owners can delete their bot and their account. Off, unless the build has NEXT_PUBLIC_DELETING=on: production gets
 * it only when the night deletes what was marked, or "after 7 days we delete" would be false. The doors ask here too.
 */
export const canDelete = () => process.env.NEXT_PUBLIC_DELETING === "on";

/** "8 January", in India: the last day on which the owner can keep the account. */
export const lastDay = (deletedAt: string) =>
  new Date(Date.parse(deletedAt) + limits.keepDays * 24 * 60 * 60_000).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  });
