import type { APIRoute } from 'astro';

export const prerender = false;

const FIELDS = ['kind', 'business', 'name', 'email', 'phone', 'address', 'website', 'category', 'message', 'marketing_consent'];

// Receives the Add / Claim / Contact forms and forwards them as JSON to
// LEAD_WEBHOOK_URL (for example an n8n webhook that emails you and logs to a sheet).
export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const form = await request.formData();
  if (form.get('company_website')) return redirect('/thanks/', 303); // honeypot: bots fill hidden fields
  const lead: Record<string, string> = { received: new Date().toISOString(), page: request.headers.get('referer') ?? '' };
  for (const f of FIELDS) lead[f] = String(form.get(f) ?? '').slice(0, 2000).trim();
  if (!lead.email || !lead.name) return new Response('Please fill in your name and email.', { status: 400 });
  lead.marketing_consent = lead.marketing_consent === 'yes' ? 'yes' : 'no';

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
