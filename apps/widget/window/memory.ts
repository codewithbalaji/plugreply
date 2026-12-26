/** What this browser remembers, so the same chat goes on for 24 hours. */
export type Memory = {
  visitorId: string;
  conversationId?: string;
  at?: number;
  /** The visitor sent the form of this chat, or skipped it. Never what they typed. */
  noForm?: true;
};

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const day = 24 * 60 * 60 * 1000;

/** A random number like crypto.randomUUID, which phones before iOS 15.4 don't have. */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  const variant = "89ab"[Number.parseInt(hex.charAt(16), 16) % 4];
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20)}`;
}

/**
 * Where it was until our new name, in December 2026. Read only until the first `remember` at the new place. We don't
 * delete it: a deploy that goes back needs it. Goes with the last step in docs/bellreply.md.
 */
const oldPlace = (place: string) => place.replace(/^bellreply:/, "plugreply:");

/** A private window can refuse to remember. Then every visit is a new chat. */
export function recall(place: string): Memory {
  try {
    const saved: Partial<Memory> | null = JSON.parse(
      localStorage.getItem(place) ?? localStorage.getItem(oldPlace(place)) ?? "null",
    );
    if (saved && uuid.test(String(saved.visitorId))) {
      const fresh = uuid.test(String(saved.conversationId)) && Date.now() - (saved.at ?? 0) < day;
      return fresh ? (saved as Memory) : { visitorId: String(saved.visitorId) };
    }
  } catch {}
  return { visitorId: newId() };
}

export function remember(place: string, memory: Memory) {
  try {
    localStorage.setItem(place, JSON.stringify(memory));
  } catch {}
}
