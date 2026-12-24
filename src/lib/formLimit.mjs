// Daily limits for the plain forms (contact, add, claim, event, group, advert), so nobody can flood the inbox.
// `kv` is the CLAIMS or MESSAGE_LIMITS KV namespace. If it is missing or fails, forms still go through:
// losing a real message is worse than letting some spam in.

/** Forms one email address, or one visitor, can send in a day. A club secretary may add several events in one go. */
export const FORMS_PER_EMAIL = 10;
export const FORMS_PER_IP = 20;

/** Counts one form. Returns false when today's limit is already used up. */
export async function countForm(kv, { email, ip }, now = new Date()) {
  if (!kv) return true;
  const day = now.toISOString().slice(0, 10);
  const counts = [[`form:n:${String(email ?? '').trim().toLowerCase()}:${day}`, FORMS_PER_EMAIL]];
  if (ip) counts.push([`form:ip:${ip}:${day}`, FORMS_PER_IP]);
  try {
    const used = await Promise.all(counts.map(async ([key]) => Number((await kv.get(key)) ?? 0)));
    if (counts.some(([, max], i) => used[i] >= max)) return false;
    await Promise.all(counts.map(([key], i) => kv.put(key, String(used[i] + 1), { expirationTtl: 26 * 60 * 60 })));
  } catch (err) {
    console.error('Form limit not counted', String(err).slice(0, 200));
  }
  return true;
}
