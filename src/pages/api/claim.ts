import type { APIRoute } from 'astro';
import { site } from '../../lib/site';
import index from '../../data/claim-index.json';
import { maskEmail, emailAtDomain, isEmail, newCode } from '../../../scripts/lib/claim.mjs';

export const prerender = false;

// Checks that someone claiming a listing belongs to the business, by emailing a 6-digit code to
//  - the email address we hold for the listing ("listing-email"), or
//  - an address they give at the business's own website domain ("domain-email").
// Needs RESEND_API_KEY and a KV namespace bound as CLAIMS (or the MESSAGE_LIMITS one).
// When a code is right, the listing is marked claimed (if GITHUB_CONTENT_TOKEN is set) and
// LEAD_WEBHOOK_URL is told. The claimant's name and email are never saved in the repository.
type Entry = { n: string; e: string; d: string; o: string; p: string };
const listings = index as Record<string, Entry>;
const CODE_TTL = 30 * 60; // seconds
const json = (body: object, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export const POST: APIRoute = async ({ request, locals }) => {
  const env = { ...(import.meta.env ?? {}), ...((locals as any).runtime?.env ?? {}) } as Record<string, any>;
  const kv = env.CLAIMS ?? env.MESSAGE_LIMITS;
  let body: Record<string, string> = {};
  try { body = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  if (body.company_website) return json({ error: 'Bad request.' }, 400); // honeypot
  if (!kv || !env.RESEND_API_KEY) return json({ error: 'not-set-up' }, 503);

  if (body.action === 'start') {
    const slug = String(body.slug ?? '');
    const l = listings[slug];
    if (!l) return json({ error: 'We could not find that listing.' }, 404);
    const method = body.method === 'domain-email' ? 'domain-email' : 'listing-email';
    let to = '';
    if (method === 'listing-email') to = l.e;
    else {
      to = String(body.email ?? '').trim().toLowerCase();
      if (!isEmail(to) || !emailAtDomain(to, l.d)) return json({ error: `Please use an email address ending in @${l.d}.` }, 400);
    }
    if (!to) return json({ error: 'We do not hold an email address for this listing.' }, 400);

    // Limits: 3 codes a day per listing, 10 a day per visitor, so nobody can flood a business with emails.
    const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
    const day = new Date().toISOString().slice(0, 10);
    for (const [key, max] of [[`claim:n:${slug}:${day}`, 3], [`claim:ip:${ip}:${day}`, 10]] as const) {
      const n = Number((await kv.get(key)) ?? 0);
      if (n >= max) return json({ error: 'Too many codes have been asked for today. Please try tomorrow or ask us to check by hand.' }, 429);
      await kv.put(key, String(n + 1), { expirationTtl: 86400 });
    }

    const id = crypto.randomUUID();
    const code = newCode();
    await kv.put(`claim:code:${id}`, JSON.stringify({ slug, method, to, code, tries: 0, name: String(body.name ?? '').slice(0, 120) }), { expirationTtl: CODE_TTL });
    const from = env.CLAIM_FROM ?? env.MESSAGE_FROM ?? `${site.siteName} <verify@${new URL(site.siteUrl).hostname.replace(/^www\./, '')}>`;
    const text = `Your ${site.siteName} code is ${code}\n\nSomeone asked to claim the free listing for ${l.n} on ${site.siteName} (${site.siteUrl}/listing/${slug}/). Type this code on the claim page to confirm it is you. It works for 30 minutes.\n\nIf this wasn't you or someone at your business, you can ignore this email. Nothing changes without the code.\n\n${site.siteName}, ${site.siteUrl}`;
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject: `${code} is your ${site.siteName} code`, text }),
    });
    if (!res.ok) {
      console.log('Resend error', res.status, await res.text());
      return json({ error: 'We could not send the code just now. Please try again later or ask us to check by hand.' }, 502);
    }
    return json({ id, sentTo: maskEmail(to) });
  }

  if (body.action === 'verify') {
    const id = String(body.id ?? '');
    const raw = id && (await kv.get(`claim:code:${id}`));
    if (!raw) return json({ error: 'That code has run out. Please ask for a new one.' }, 400);
    const c = JSON.parse(raw);
    if (String(body.code ?? '').replace(/\D/g, '') !== c.code) {
      c.tries += 1;
      if (c.tries >= 5) { await kv.delete(`claim:code:${id}`); return json({ error: 'Too many wrong tries. Please ask for a new code.' }, 400); }
      await kv.put(`claim:code:${id}`, JSON.stringify(c), { expirationTtl: CODE_TTL });
      return json({ error: 'That code is not right. Please check the email and try again.' }, 400);
    }
    await kv.delete(`claim:code:${id}`);
    const at = new Date().toISOString();
    // The claim form sent next carries this id; /api/lead/ looks it up to mark the details as verified.
    await kv.put(`claim:ok:${id}`, JSON.stringify({ slug: c.slug, method: c.method, email: c.to, at }), { expirationTtl: 2 * 86400 });

    let marked = false;
    const token = env.GITHUB_CONTENT_TOKEN;
    if (token) {
      try { marked = await markClaimed(token, env.GITHUB_CONTENT_BRANCH ?? 'main', c.slug, c.method, at.slice(0, 10)); }
      catch (err) { console.log('Could not mark listing claimed', String(err).slice(0, 300)); }
    }
    const hook = env.LEAD_WEBHOOK_URL;
    if (hook) {
      await fetch(hook, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'claim-verified', received: at, business: listings[c.slug]?.n, listing_slug: c.slug, name: c.name, email: c.to, claim_method: c.method, marked_claimed: marked ? 'yes' : 'no' }),
      }).catch(() => {});
    }
    return json({ ok: true, id });
  }

  return json({ error: 'Bad request.' }, 400);
};

/** Sets claimed, claimVerifiedBy and claimedAt on the listing file in GitHub. */
async function markClaimed(token: string, branch: string, slug: string, method: string, date: string) {
  const url = `https://api.github.com/repos/${site.githubRepo}/contents/src/content/listings/${slug}.json`;
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'sb-directory-forms', 'X-GitHub-Api-Version': '2022-11-28' };
  const cur = await fetch(`${url}?ref=${branch}`, { headers });
  if (!cur.ok) throw new Error(`GitHub ${cur.status}`);
  const file = await cur.json() as { content: string; sha: string };
  const bytes = Uint8Array.from(atob(file.content.replace(/\n/g, '')), (ch) => ch.charCodeAt(0));
  const d = JSON.parse(new TextDecoder().decode(bytes));
  if (d.claimed) return true;
  Object.assign(d, { claimed: true, claimVerifiedBy: method, claimedAt: date });
  const out = new TextEncoder().encode(JSON.stringify(d, null, 2) + '\n');
  let bin = '';
  for (const b of out) bin += String.fromCharCode(b);
  const res = await fetch(url, { method: 'PUT', headers, body: JSON.stringify({ message: `Listing claimed: ${d.name} (verified by ${method})`, content: btoa(bin), sha: file.sha, branch }) });
  if (!res.ok) throw new Error(`GitHub ${res.status}: ${await res.text()}`);
  return true;
}
