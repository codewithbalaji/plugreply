/** What this browser remembers, so the same chat goes on for 24 hours. */
export type Memory = { visitorId: string; conversationId?: string; at?: number };

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const day = 24 * 60 * 60 * 1000;

/** A private window can refuse to remember. Then every visit is a new chat. */
export function recall(place: string): Memory {
  try {
    const saved: Partial<Memory> | null = JSON.parse(localStorage.getItem(place) ?? "null");
    if (saved && uuid.test(String(saved.visitorId))) {
      const fresh = uuid.test(String(saved.conversationId)) && Date.now() - (saved.at ?? 0) < day;
      return fresh ? (saved as Memory) : { visitorId: String(saved.visitorId) };
    }
  } catch {}
  return { visitorId: crypto.randomUUID() };
}

export function remember(place: string, memory: Memory) {
  try {
    localStorage.setItem(place, JSON.stringify(memory));
  } catch {}
}
