import { AppError } from "@plugreply/shared/errors";
import type { limits } from "@plugreply/shared/limits";

/** The bindings in wrangler.jsonc. A test compares their numbers with limits.ts. */
const bindings = {
  requestsPerIp: "REQUESTS_PER_IP",
  windowsPerIp: "WINDOWS_PER_IP",
  newChatsPerIp: "NEW_CHATS_PER_IP",
  messagesPerChat: "MESSAGES_PER_CHAT",
  messagesPerBot: "MESSAGES_PER_BOT",
} as const satisfies Partial<Record<keyof typeof limits, string>>;

export type SpeedLimits = Partial<Record<(typeof bindings)[keyof typeof bindings], RateLimit>>;

let told = false;

/**
 * Counts one more for `key` (ipKey, a chat's id or a bot's id) and throws RATE_LIMITED over the limit.
 * When Cloudflare can't count, people get through: a chat that works matters more.
 */
export async function checkSpeed(env: SpeedLimits, name: keyof typeof bindings, key: string) {
  let success = true;
  try {
    const limit = env[bindings[name]];
    if (!limit) throw new Error("missing");
    ({ success } = await limit.limit({ key }));
  } catch {
    if (!told) console.error(JSON.stringify({ event: "no_speed_limit", limit: bindings[name] }));
    told = true;
  }
  if (!success) {
    const words = "You're sending messages quickly. Please wait a moment.";
    throw new AppError("RATE_LIMITED", words, undefined, 60);
  }
}

/** One visitor. An IPv6 home or phone has a whole /64 of addresses, so only the first half counts. */
export function ipKey(ip: string): string {
  if (!ip.includes(":")) return ip;
  const [start = "", end = ""] = ip.split("::");
  const first = start.split(":").filter(Boolean);
  const last = end.split(":").filter(Boolean);
  const zeros = ip.includes("::")
    ? Array(Math.max(0, 8 - first.length - last.length)).fill("0")
    : [];
  return [...first, ...zeros, ...last]
    .slice(0, 4)
    .map((part) => part.replace(/^0+(?=.)/, "").toLowerCase())
    .join(":");
}
