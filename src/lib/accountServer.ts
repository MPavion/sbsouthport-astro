// What the account and announcement routes share: settings, the sign-in cookie and reading a listing as it is now.
import type { APIContext } from 'astro';
import { site } from './site';
import { contentEnv, readJson } from './githubContent';
import { COOKIE, SESSION_TTL, sessionEmail, getAccount } from './accounts.mjs';

export const ACCOUNT_CONSENT_VERSION = '2026-12-22';
export const TERMS_TEXT = `I agree to the ${site.siteName} terms of use, including emails about my account and listing.`;
export const OFFERS_TEXT = (site as { accountOffersText?: string }).accountOffersText || site.marketingOptInText;

/** What the built-in list holds for each live listing (scripts/build_claim_index.mjs). Empty fields are left out. */
export type IndexEntry = { n: string; e?: string; d?: string; o?: string; p?: string; u?: string };

export const json = (body: object, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

export function settings(locals: unknown) {
  const env = { ...(import.meta.env ?? {}), ...((locals as any).runtime?.env ?? {}) } as Record<string, any>;
  return { env, kv: env.CLAIMS ?? env.MESSAGE_LIMITS };
}

/** Changes are only accepted from this site's own pages, so another site can't act for someone who is signed in. */
export const sameSite = (request: Request, url: URL) => request.headers.get('Origin') === url.origin;

export async function signedIn({ cookies }: Pick<APIContext, 'cookies'>, kv: any) {
  const token = cookies.get(COOKIE)?.value ?? '';
  const email: string | null = token ? await sessionEmail(kv, token) : null;
  return { token, email, account: email ? await getAccount(kv, email) : null };
}

export const cookieOptions = (url: URL) =>
  ({ path: '/', httpOnly: true, secure: url.protocol === 'https:', sameSite: 'lax', maxAge: SESSION_TTL }) as const;

/** The listing file as it is in the repository now, which can be newer than the built site. */
export async function currentListing(env: Record<string, any>, slug: string): Promise<Record<string, any> | null> {
  const path = `src/content/listings/${slug}.json`;
  const g = contentEnv(env);
  if (g) return (await readJson(g, path))?.data ?? null;
  const r = await fetch(`https://raw.githubusercontent.com/${site.githubRepo}/main/${path}`);
  return r.ok ? await r.json() : null;
}
