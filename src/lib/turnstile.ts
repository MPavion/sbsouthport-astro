// Cloudflare Turnstile, the "are you human" check. It needs two keys from the same widget:
//   the public site key     turnstileSiteKey in site.config.json (or PUBLIC_TURNSTILE_SITE_KEY at build time)
//   the private secret key  TURNSTILE_SECRET_KEY in Cloudflare
import { site } from './site';

export const turnstileSiteKey: string = (site as { turnstileSiteKey?: string }).turnstileSiteKey || import.meta.env.PUBLIC_TURNSTILE_SITE_KEY || '';

/**
 * Returns true when the check passed, false when it did not, null when it isn't set up.
 * Without the site key the pages can't show the check, so nobody is asked to pass it.
 */
export async function human(env: Record<string, any>, token: string, ip: string): Promise<boolean | null> {
  if (!env.TURNSTILE_SECRET_KEY || !turnstileSiteKey) return null;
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
