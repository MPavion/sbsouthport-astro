import type { APIRoute } from 'astro';
import index from '../../data/claim-index.json';
import { officerMatch } from '../../../scripts/lib/claim.mjs';
import { leadWebhook } from '../../lib/leadWebhook';
import { formGuard } from '../../lib/formGuard';

export const prerender = false;

const FIELDS = ['kind', 'business', 'name', 'email', 'phone', 'address', 'website', 'category', 'message', 'terms_consent', 'terms_text', 'marketing_consent', 'marketing_text', 'consent_version', 'news', 'team', 'socials', 'reviews', 'publish_consent', 'publish_text', 'photo_consent', 'photo_text', 'claim_id', 'listing_slug', 'business_type'];

// Receives the Add / Claim / Contact forms and forwards them as JSON to
// LEAD_WEBHOOK_URL (for example an n8n webhook that emails you and logs to a sheet).
export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const form = await request.formData();
  if (form.get('company_website')) return redirect('/thanks/', 303); // honeypot: bots fill hidden fields
  const lead: Record<string, string> = { received: new Date().toISOString(), page: request.headers.get('referer') ?? '' };
  for (const f of FIELDS) lead[f] = String(form.get(f) ?? '').slice(0, 2000).trim();
  if (!lead.email || !lead.name) return new Response('Please fill in your name and email.', { status: 400 });
  // Only the contact form has this box: the other forms are for businesses adding or claiming a listing.
  if (lead.kind === 'contact' && form.get('not_selling') !== 'yes') return new Response("This form isn't for sales messages. Please go back and tick the box to confirm you're not selling anything.", { status: 400 });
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
  const refused = await formGuard(request, env, form, lead.email);
  if (refused) return refused;
  // Claims: was the claimant checked by an emailed code (/api/claim/)? If not, give a hint for a check by hand.
  if (lead.kind === 'claim') {
    const kv = env.CLAIMS ?? env.MESSAGE_LIMITS;
    const ok = lead.claim_id && kv ? await kv.get(`claim:ok:${lead.claim_id}`) : null;
    const l = (index as Record<string, { n: string; o: string; p: string }>)[lead.listing_slug];
    if (ok) {
      const v = JSON.parse(ok);
      lead.claim_status = 'verified';
      lead.claim_method = v.method;
      lead.claim_verified_email = v.email;
      lead.listing_slug = v.slug;
    } else {
      lead.claim_status = 'not verified: check by hand before changing the listing';
      const director = l ? officerMatch(lead.name, l.o) : null;
      lead.claim_checks = [
        director ? `Name matches Companies House officer ${director} (a hint, not proof)` : l?.o ? `Name does not match the Companies House officers (${l.o})` : '',
        l?.p ? `Call the number on the listing (${l.p}) and ask for ${lead.name || 'the claimant'}` : '',
        'Or ask for a document showing the business name and address (bill, rates letter, licence)',
      ].filter(Boolean).join(' | ');
    }
  }
  const send = leadWebhook(env);
  if (send) {
    const res = await send(lead).catch(() => null);
    if (!res?.ok) return new Response('Sorry, something went wrong. Please email us instead.', { status: 502 });
  } else {
    console.log('LEAD (no LEAD_WEBHOOK_URL set)', lead);
  }
  return redirect('/thanks/', 303);
};
