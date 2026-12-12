import type { APIRoute } from 'astro';

export const prerender = false;

const FIELDS = ['kind', 'business', 'name', 'email', 'phone', 'address', 'website', 'category', 'message', 'terms_consent', 'terms_text', 'marketing_consent', 'marketing_text', 'consent_version', 'news', 'team', 'socials', 'reviews', 'publish_consent', 'publish_text', 'photo_consent', 'photo_text'];

// Receives the Add / Claim / Contact forms and forwards them as JSON to
// LEAD_WEBHOOK_URL (for example an n8n webhook that emails you and logs to a sheet).
export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const form = await request.formData();
  if (form.get('company_website')) return redirect('/thanks/', 303); // honeypot: bots fill hidden fields
  const lead: Record<string, string> = { received: new Date().toISOString(), page: request.headers.get('referer') ?? '' };
  for (const f of FIELDS) lead[f] = String(form.get(f) ?? '').slice(0, 2000).trim();
  if (!lead.email || !lead.name) return new Response('Please fill in your name and email.', { status: 400 });
  if (lead.kind !== 'contact' && lead.terms_consent !== 'yes') return new Response('Please agree to the terms to submit your listing.', { status: 400 });
  if ((lead.news || lead.team) && lead.publish_consent !== 'yes') return new Response('Please tick the box confirming we may show your news and team on the listing.', { status: 400 });
  // Consent record: what was agreed, when, and the exact wording shown.
  lead.publish_consent = lead.publish_consent === 'yes' ? 'yes' : 'no';
  lead.publish_consent_at = lead.publish_consent === 'yes' ? lead.received : '';
  if (lead.publish_consent !== 'yes') lead.publish_text = '';
  lead.photo_consent = lead.photo_consent === 'yes' ? 'yes' : 'no';
  lead.photo_consent_at = lead.photo_consent === 'yes' ? lead.received : '';
  if (lead.photo_consent !== 'yes') lead.photo_text = '';
  lead.terms_consent = lead.terms_consent === 'yes' ? 'yes' : 'no';
  lead.terms_consent_at = lead.terms_consent === 'yes' ? lead.received : '';
  lead.marketing_consent = lead.marketing_consent === 'yes' ? 'yes' : 'no';
  lead.marketing_consent_at = lead.marketing_consent === 'yes' ? lead.received : '';
  if (lead.marketing_consent !== 'yes') lead.marketing_text = '';

  const env = (locals as any).runtime?.env ?? {};
  const hook = env.LEAD_WEBHOOK_URL ?? import.meta.env.LEAD_WEBHOOK_URL;
  if (hook) {
    const res = await fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(lead) });
    if (!res.ok) return new Response('Sorry, something went wrong. Please email us instead.', { status: 502 });
  } else {
    console.log('LEAD (no LEAD_WEBHOOK_URL set)', lead);
  }
  return redirect('/thanks/', 303);
};
