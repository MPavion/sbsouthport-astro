/** The "are you human" check. Returns true when it passed, false when it did not, null when it isn't set up. */
export async function human(env: Record<string, any>, token: string, ip: string): Promise<boolean | null> {
  if (!env.TURNSTILE_SECRET_KEY) return null;
  if (!token) return false;
  const body = new FormData();
  body.append('secret', env.TURNSTILE_SECRET_KEY);
  body.append('response', token);
  if (ip) body.append('remoteip', ip);
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    return !!((await r.json()) as { success?: boolean }).success;
  } catch {
    return false;
  }
}
