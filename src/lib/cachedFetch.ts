// Keeps an outside service's answer for a while, so a busy day on the site is still one request to them.
// Uses the site's KV store when it has one, and memory otherwise.
const memory = new Map<string, { at: number; value: unknown }>();
const KEEP = 60 * 60 * 24;

export async function cached<T>(kv: any, key: string, seconds: number, load: () => Promise<T>): Promise<T | null> {
  const now = Date.now();
  let old = memory.get(key) as { at: number; value: T } | undefined;
  if (!old || now - old.at > seconds * 1000) {
    const saved = await kv?.get(key, 'json').catch(() => null);
    if (saved && (!old || saved.at > old.at)) old = saved;
  }
  if (old && now - old.at <= seconds * 1000) { memory.set(key, old); return old.value; }
  try {
    const entry = { at: now, value: await load() };
    memory.set(key, entry);
    await kv?.put(key, JSON.stringify(entry), { expirationTtl: KEEP }).catch(() => {});
    return entry.value;
  } catch (e) {
    console.log(`${key}: could not refresh`, String(e));
    // A slightly old answer beats none, but not one from yesterday.
    return old && now - old.at < 6 * 3600 * 1000 ? old.value : null;
  }
}
