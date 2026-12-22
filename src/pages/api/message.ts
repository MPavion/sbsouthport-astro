import type { APIRoute } from 'astro';
import { leadWebhook } from '../../lib/leadWebhook';
import { site } from '../../lib/site';
import { mailer } from '../../lib/mailer.mjs';
import { startCode, checkCode, isVerified, codeEmail } from '../../lib/emailCheck.mjs';
import recipients from '../../data/message-recipients.json';
import { validateMessage, businessEmail, visitorEmail, consentText, CONSENT_VERSION, EMAIL_DAILY_LIMIT, remainingToday } from '../../lib/messaging.mjs';

export const prerender = false;

// "Message several businesses": one visitor message, sent separately to each business they ticked.
// Asked twice: the first time a 6-digit code is emailed to the visitor and the answer is { needCode: true, codeId };
// the page then sends the same form again with the code. Nothing goes to a business until the code is right.
// A browser that has confirmed its address keeps a token for a day and skips the code.
//
// Settings (Cloudflare → Pages project → Settings → Variables and secrets):
//   MAIL_WEBHOOK_URL      the n8n webhook that sends the emails (see src/lib/mailer.mjs). Without it, or without its
//                         secret, nothing is emailed and the visitor is shown phone numbers instead.
//   TURNSTILE_SECRET_KEY  with PUBLIC_TURNSTILE_SITE_KEY at build time: the "are you human" check, before a code is emailed. Optional.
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
  // The check belongs to the step that asks for a code; a typed code already followed it.
  const codeId = String(input.codeId ?? '');
  const human = env.TURNSTILE_SECRET_KEY && !codeId ? await turnstileOk(env.TURNSTILE_SECRET_KEY, String(input.turnstile ?? ''), ip) : null;
  if (human === false) return json({ ok: false, error: 'The "are you human" check did not work. Please tick it again and resend.' }, 400);

  const siteUrl = String(site.siteUrl).replace(/\/$/, '');
  const chosen = data.slugs.filter((s) => list[s]).map((slug) => ({ slug, ...list[slug] }));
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

  const sendEmails = mailer(env, site.siteName);
  const kv = env.MESSAGE_LIMITS;

  // Businesses reply straight to the visitor's address, so make sure it is theirs first.
  let verified = '';
  let codeFailed = false;
  if (sendEmails && kv) {
    const token = String(input.verified ?? '');
    if (codeId) {
      const r = await checkCode(kv, { id: codeId, code: input.code, email: data.email });
      if (!r.ok) return json({ ok: false, error: r.error }, 400);
      verified = r.token!;
    } else if (await isVerified(kv, token, data.email)) {
      verified = token;
    } else {
      const c = await startCode(kv, { email: data.email, ip });
      if (!c.ok) return json({ ok: false, error: c.error }, 429);
      const m = codeEmail({ siteName: site.siteName, siteUrl, name: data.name, code: c.code });
      if ((await sendEmails([{ id: 'code', to: data.email, subject: m.subject, text: m.text }])).has('code')) return json({ ok: true, needCode: true, codeId: c.id });
      codeFailed = true; // fall through: the visitor is shown phone numbers instead
    }
  }

  let sent: typeof chosen = [];
  if (sendEmails && limits && verified) {
    // One email per business, never one email with everyone in To or Cc.
    const ok = await sendEmails(chosen.map((b) => {
      const m = businessEmail({ siteName: site.siteName, siteUrl, business: b.name, slug: b.slug, data, others: chosen.length - 1 });
      return { id: b.slug, to: b.email, replyTo: data.email, subject: m.subject, text: m.text };
    }));
    sent = chosen.filter((b) => ok.has(b.slug));
    // Count every email asked for, not just confirmed ones: if n8n answers late, some may still have gone.
    await limits.add(chosen.length);
  } else if (codeFailed) {
    console.log('MESSAGE: nothing emailed (the code could not be sent)');
  } else {
    console.log('MESSAGE: nothing emailed (MAIL_WEBHOOK_URL, its secret or MESSAGE_LIMITS not set)');
  }
  const notSent = chosen.filter((b) => !sent.includes(b));

  // Copy to the visitor. Their address is confirmed by now, so the form can't be used to email strangers.
  let copy = false;
  if (sendEmails && sent.length) {
    const m = visitorEmail({ siteName: site.siteName, siteUrl, data, sent, notSent });
    copy = (await sendEmails([{ id: 'copy', to: data.email, subject: m.subject, text: m.text }])).has('copy');
  }

  // Log the enquiry, like the other forms. No marketing consent is asked for or implied here.
  const send = leadWebhook(env);
  const lead = {
    kind: 'message', received, page: request.headers.get('referer') ?? '',
    name: data.name, email: data.email, phone: data.phone, postcode: data.postcode, message: data.message,
    businesses: chosen.map((b) => ({ slug: b.slug, name: b.name, sent: sent.includes(b) })),
    sent_count: sent.length, terms_consent: 'yes', terms_consent_at: received, terms_text: consentText(site.siteName),
    consent_version: CONSENT_VERSION, marketing_consent: 'no', human_check: env.TURNSTILE_SECRET_KEY ? 'passed' : 'not set up', email_checked: verified ? 'yes' : 'no',
  };
  if (send) {
    await send(lead).catch(() => {});
  } else {
    console.log('MESSAGE LEAD (no LEAD_WEBHOOK_URL set)', JSON.stringify({ ...lead, message: `[${data.message.length} chars]` }));
  }

  // Businesses that couldn't be emailed come back with their phone and contact page, so the visitor can still reach them.
  const pub = (b: (typeof chosen)[number]) => ({ slug: b.slug, name: b.name, phone: b.phone, contactFormUrl: b.contactFormUrl });
  const gone = data.unknown.map((slug: string) => ({ slug, name: '', phone: '', contactFormUrl: '' }));
  return json({ ok: true, sent: sent.map(pub), notSent: [...notSent.map(pub), ...gone], copy, verified });
};
