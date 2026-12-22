// Checks that a visitor owns the email address they give before their message goes to any business:
// businesses reply straight to that address, so it has to be real and theirs.
// A 6-digit code is emailed; once it is typed in, that address stays confirmed for a day on that browser.
// `kv` is the MESSAGE_LIMITS KV namespace. No email is sent from here, so the tests can run it directly.
import { newCode } from '../../scripts/lib/claim.mjs';

export const CODE_TTL = 30 * 60; // seconds
export const VERIFIED_TTL = 24 * 60 * 60;
export const MAX_TRIES = 5;
/** Codes one address, or one visitor, can ask for in a day, so the form can't be used to pester someone. */
export const CODES_PER_EMAIL = 5;
export const CODES_PER_IP = 15;

const norm = (email) => String(email ?? '').trim().toLowerCase();

/** Makes a code for this address. Returns { ok: true, id, code } or { ok: false, error }. */
export async function startCode(kv, { email, ip }, now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  const counts = [[`msgcode:n:${norm(email)}:${day}`, CODES_PER_EMAIL], [`msgcode:ip:${ip || 'unknown'}:${day}`, CODES_PER_IP]];
  const used = await Promise.all(counts.map(async ([key]) => Number((await kv.get(key)) ?? 0)));
  if (counts.some(([, max], i) => used[i] >= max)) {
    return { ok: false, error: 'Too many codes have been asked for today. Please try again tomorrow, or call the businesses directly.' };
  }
  await Promise.all(counts.map(([key], i) => kv.put(key, String(used[i] + 1), { expirationTtl: 26 * 60 * 60 })));
  const id = crypto.randomUUID();
  const code = newCode();
  await kv.put(`msgcode:${id}`, JSON.stringify({ email: norm(email), code, tries: 0 }), { expirationTtl: CODE_TTL });
  return { ok: true, id, code };
}

/** Checks a typed code. Returns { ok: true, token } or { ok: false, error, expired }. The token proves the address for a day. */
export async function checkCode(kv, { id, code, email }) {
  const key = `msgcode:${id}`;
  const raw = await kv.get(key);
  const saved = raw ? JSON.parse(raw) : null;
  if (!saved || saved.email !== norm(email)) return { ok: false, expired: true, error: 'That code has run out. Please ask for a new one.' };
  if (String(code ?? '').replace(/\D/g, '') !== saved.code) {
    saved.tries += 1;
    if (saved.tries >= MAX_TRIES) {
      await kv.delete(key);
      return { ok: false, expired: true, error: 'Too many wrong tries. Please ask for a new code.' };
    }
    await kv.put(key, JSON.stringify(saved), { expirationTtl: CODE_TTL });
    return { ok: false, expired: false, error: 'That code is not right. Please check the email and try again.' };
  }
  await kv.delete(key);
  const token = crypto.randomUUID();
  await kv.put(`msgok:${token}`, saved.email, { expirationTtl: VERIFIED_TTL });
  return { ok: true, token };
}

/** True if this browser already confirmed this address today. */
export async function isVerified(kv, token, email) {
  return !!token && (await kv.get(`msgok:${token}`)) === norm(email);
}

export function codeEmail({ siteName, siteUrl, name, code }) {
  return {
    subject: `${code} is your ${siteName} code`,
    text: `Hello ${name},\n\nYour code is ${code}\n\nType it on ${siteName} to send your message. It works for 30 minutes. We ask for it so that businesses know they are replying to the right person.\n\nIf you did not write a message on ${siteName}, you can ignore this email. Nothing is sent without the code.\n\n${siteName}, ${siteUrl}`,
  };
}
