import type { APIRoute } from 'astro';
import { site } from '../../lib/site';
import recipients from '../../data/message-recipients.json';
import { validateMessage, businessEmail, visitorEmail, consentText, CONSENT_VERSION, EMAIL_DAILY_LIMIT, remainingToday } from '../../lib/messaging.mjs';

export const prerender = false;

// "Message several businesses": one visitor message, sent separately to each business they ticked.
//
// Settings (Cloudflare → Pages project → Settings → Variables and secrets):
//   RESEND_API_KEY        sends the emails (Resend). Without it nothing is emailed and the visitor is shown phone numbers instead.
//   MESSAGE_FROM          sender, e.g. "SB Southport <messages@sbsouthport.com>" (the domain must be verified in Resend).
//   TURNSTILE_SECRET_KEY  with PUBLIC_TURNSTILE_SITE_KEY at build time: the "are you human" check. Needed for the copy to the visitor.
//   MESSAGE_LIMITS        KV namespace binding (free plan is fine). Counts business emails per sender address
//                         (EMAIL_DAILY_LIMIT a day) and per IP. Required: without it no emails are sent.
//   LEAD_WEBHOOK_URL      every enquiry is logged here (who, which businesses, the consent wording), like the other forms.
//
// Business email addresses are only read here, from the build-time list. The page sends listing ids,
// never addresses, so the form can't be used to email anyone else.

type Recipient = { name: string; email: string; phone: string; contactFormUrl: string };
const list = recipients as Record<string, Recipient>;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

async function turnstileOk(secret: string, token: string, ip: string) {
  if (!token) return false;
  const body = new FormData();
  body.append('secret', secret);
  body.append('response', token);
  if (ip) body.append('remoteip', ip);
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    return !!((await r.json()) as { success?: boolean }).success;
  } catch {
    return false;
  }
}

// Daily counts of business emails sent, per sender email and per IP. KV is eventually consistent,
// so two sends in the same second could both pass; that is fine for a limit of this size.
async function usedToday(kv: any, email: string, ip: string) {
  const day = new Date().toISOString().slice(0, 10);
  const keys = { email: `msg:${day}:email:${email}`, ip: `msg:${day}:ip:${ip}` };
  const [e, i] = await Promise.all([kv.get(keys.email), kv.get(keys.ip)]);
  const used = { email: Number(e ?? 0), ip: Number(i ?? 0) };
  const add = (n: number) => Promise.all([
    kv.put(keys.email, String(used.email + n), { expirationTtl: 60 * 60 * 26 }),
    kv.put(keys.ip, String(used.ip + n), { expirationTtl: 60 * 60 * 26 }),
  ]);
  return { used, add };
}

async function sendBatch(apiKey: string, emails: Record<string, unknown>[]) {
  const r = await fetch('https://api.resend.com/emails/batch', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(emails),
  });
  if (!r.ok) console.error('Resend error', r.status, await r.text().catch(() => ''));
  return r.ok;
}

export const POST: APIRoute = async ({ request, locals }) => {
  let input: Record<string, any>;
  try {
    input = await request.json();
  } catch {
    return json({ ok: false, error: 'Something went wrong. Please try again.' }, 400);
  }
  // Bots fill the hidden field, or submit faster than anyone can type a message. Pretend it worked.
  if (input.company_website || (Number(input.started) && Date.now() - Number(input.started) < 5000)) return json({ ok: true, sent: [], notSent: [] });

  const checked = validateMessage(input, list);
  if (!checked.ok) return json({ ok: false, error: checked.error }, 400);
  const data = checked.data;

  const env = { ...(import.meta.env ?? {}), ...((locals as any).runtime?.env ?? {}) } as Record<string, any>;
  const ip = request.headers.get('CF-Connecting-IP') ?? '';
  const human = env.TURNSTILE_SECRET_KEY ? await turnstileOk(env.TURNSTILE_SECRET_KEY, String(input.turnstile ?? ''), ip) : null;
  if (human === false) return json({ ok: false, error: 'The "are you human" check did not work. Please tick it again and resend.' }, 400);

  const siteUrl = String(site.siteUrl).replace(/\/$/, '');
  const chosen = data.slugs.filter((s) => list[s]).map((slug) => ({ slug, ...list[slug] }));
  const from = env.MESSAGE_FROM || `${site.siteName} <messages@${new URL(siteUrl).host}>`;
  const received = new Date().toISOString();

  // Daily limit per sender address. Without the KV store the limit can't be kept, so nothing is emailed.
  const limits = env.MESSAGE_LIMITS ? await usedToday(env.MESSAGE_LIMITS, data.email.toLowerCase(), ip) : null;
  if (limits) {
    const left = remainingToday(limits.used);
    if (chosen.length > left) {
      return json({ ok: false, error: left
        ? `You can message ${left} more ${left === 1 ? 'business' : 'businesses'} today. Please untick some, or call the others directly.`
        : `You have reached today's limit of ${EMAIL_DAILY_LIMIT} businesses. Please try again tomorrow, or call them directly.` }, 429);
    }
  }

  let sent = chosen;
  let notSent: typeof chosen = [];
  if (env.RESEND_API_KEY && limits) {
    // One email per business, never one email with everyone in To or Cc.
    const emails = chosen.map((b) => {
      const m = businessEmail({ siteName: site.siteName, siteUrl, business: b.name, slug: b.slug, data, others: chosen.length - 1 });
      return { from, to: [b.email], reply_to: `${data.name.replace(/["<>]/g, '')} <${data.email}>`, subject: m.subject, text: m.text, headers: { 'X-Entity-Ref-ID': `${received}-${b.slug}` } };
    });
    if (await sendBatch(env.RESEND_API_KEY, emails)) await limits.add(chosen.length);
    else { sent = []; notSent = chosen; }
  } else {
    console.log('MESSAGE: nothing emailed (RESEND_API_KEY or MESSAGE_LIMITS not set)');
    sent = [];
    notSent = chosen;
  }

  // Copy to the visitor, only after the human check, so the form can't be used to email strangers.
  if (env.RESEND_API_KEY && human && sent.length) {
    const m = visitorEmail({ siteName: site.siteName, siteUrl, data, sent, notSent });
    await sendBatch(env.RESEND_API_KEY, [{ from, to: [data.email], subject: m.subject, text: m.text }]);
  }

  // Log the enquiry, like the other forms. No marketing consent is asked for or implied here.
  const hook = env.LEAD_WEBHOOK_URL;
  const lead = {
    kind: 'message', received, page: request.headers.get('referer') ?? '',
    name: data.name, email: data.email, phone: data.phone, postcode: data.postcode, message: data.message,
    businesses: chosen.map((b) => ({ slug: b.slug, name: b.name, sent: sent.includes(b) })),
    sent_count: sent.length, terms_consent: 'yes', terms_consent_at: received, terms_text: consentText(site.siteName),
    consent_version: CONSENT_VERSION, marketing_consent: 'no', human_check: human === null ? 'not set up' : 'passed',
  };
  if (hook) {
    // Same shape as src/lib/leadWebhook.ts (PR 17): secret header + site name. Switch to that helper once both are merged.
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (env.LEAD_WEBHOOK_SECRET) headers['X-Webhook-Secret'] = env.LEAD_WEBHOOK_SECRET;
    await fetch(hook, { method: 'POST', headers, body: JSON.stringify({ site: site.siteName, ...lead }) }).catch(() => {});
  } else {
    console.log('MESSAGE LEAD (no LEAD_WEBHOOK_URL set)', JSON.stringify({ ...lead, message: `[${data.message.length} chars]` }));
  }

  // Businesses that couldn't be emailed come back with their phone and contact page, so the visitor can still reach them.
  const pub = (b: (typeof chosen)[number]) => ({ slug: b.slug, name: b.name, phone: b.phone, contactFormUrl: b.contactFormUrl });
  const gone = data.unknown.map((slug: string) => ({ slug, name: '', phone: '', contactFormUrl: '' }));
  return json({ ok: true, sent: sent.map(pub), notSent: [...notSent.map(pub), ...gone], copy: !!(env.RESEND_API_KEY && human && sent.length) });
};
