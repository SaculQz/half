const KEEP_MS = 10 * 60_000, RETRY_MS = 3_000;
interface Slot<T> { doc: T | null; at: number; share: number; failedAt: number; busy: Promise<T> | null }

/**
 * One shared copy per key. Visitors who arrive together wait on the same request, and nobody triggers another until
 * the copy has run out. If the provider fails, the last real answer is passed on, marked stale and still carrying its
 * own time, for up to ten minutes.
 */
export function shared<T extends { asOf: string; stale: boolean }>(load: (key: string, now: number) => Promise<{ doc: T; share: number }>, now: () => number = Date.now, most = 30) {
  const slots = new Map<string, Slot<T>>();
  const ask = async (key: string, slot: Slot<T>): Promise<T> => {
    try {
      const { doc, share } = await load(key, now());
      if (!slot.doc || slot.doc.asOf <= doc.asOf) slot.doc = doc; // a slower cache upstream never takes a game backwards
      Object.assign(slot, { at: now(), share, failedAt: 0 });
      return slot.doc;
    } catch (e) {
      slot.failedAt = now();
      if (slot.doc && now() - Date.parse(slot.doc.asOf) < KEEP_MS) return { ...slot.doc, stale: true };
      throw e;
    } finally { slot.busy = null; }
  };
  return async (key: string): Promise<T> => {
    let slot = slots.get(key);
    if (!slot) { if (slots.size >= most) slots.clear(); slots.set(key, (slot = { doc: null, at: -Infinity, share: 0, failedAt: 0, busy: null })); }
    if (slot.busy) return slot.busy;
    if (slot.failedAt && now() - slot.failedAt < RETRY_MS) { if (slot.doc) return { ...slot.doc, stale: true }; throw new Error("upstream failed moments ago"); }
    if (slot.doc && !slot.failedAt && now() - slot.at < slot.share) return slot.doc;
    return (slot.busy = ask(key, slot));
  };
}

/** Fetches JSON from ESPN and says when ESPN produced it, going by the age its own cache reports. */
export async function fetchEspn(url: string, get: typeof fetch, now: number): Promise<{ body: unknown; asOf: string }> {
  const res = await get(url, { cache: "no-store", signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`upstream ${res.status}`);
  return { body: await res.json(), asOf: new Date(now - Math.max(0, Number(res.headers.get("age")) || 0) * 1000).toISOString() };
}
