import type { APIRoute } from 'astro';
import { site } from '../../lib/site';
import { slugify } from '../../lib/recurrence.mjs';
import { leadWebhook } from '../../lib/leadWebhook';
import { formGuard } from '../../lib/formGuard';
import { contentEnv, createFile, textToB64, bytesToB64 } from '../../lib/githubContent';
import { stripeEnv, stripe } from '../../lib/stripe';

export const prerender = false;

// Self-serve advert signup from /advertise/.
// 1. Saves the banner (and any uploaded picture) to the repository as "Signed up, payment not finished".
//    No contact name or email goes in the repository, which is public.
// 2. Sends the signup, with the private contact details and consent record, to LEAD_WEBHOOK_URL.
// 3. Sends the advertiser to Stripe Checkout for a monthly subscription. The Stripe webhook
//    (/api/stripe-webhook/) then marks the banner "Paid, waiting for your approval".
// Without STRIPE_SECRET_KEY the signup is still saved and sent on, and the advertiser is told we'll email a payment link.

const MAX_BYTES = 400 * 1024;
const TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const PAGES = ['home', 'news', 'whats-on', 'categories'];
const isUrl = (s: string) => /^https?:\/\/[^\s]+\.[^\s]+$/i.test(s);
const bad = (msg: string) => new Response(msg + ' Please go back and try again.', { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const form = await request.formData();
  if (form.get('company_website')) return redirect('/thanks/', 303); // honeypot
  const started = Number(form.get('started') || 0);
  if (started && Date.now() - started < 4000) return redirect('/thanks/', 303);

  const received = new Date().toISOString();
  const text = (k: string, max = 200) => String(form.get(k) ?? '').slice(0, max).trim();
  const f = {
    business: text('business', 80), headline: text('headline', 70), subline: text('subline', 110), url: text('url', 300),
    name: text('name', 100), email: text('email', 200), phone: text('phone', 40), message: text('message', 1000),
    terms_consent: text('terms_consent'), terms_text: text('terms_text', 500),
    marketing_consent: text('marketing_consent') === 'yes' ? 'yes' : 'no', marketing_text: text('marketing_text', 500),
    consent_version: text('consent_version', 40),
  };
  if (!f.business) return bad('Please give your business name.');
  if (!isUrl(f.url)) return bad('Please give the web address the banner should link to, starting with https://');
  if (!f.name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) return bad('Please give your name and email address.');
  if (f.terms_consent !== 'yes') return bad('Please tick the box to agree to the advertising terms.');
  const pages = [...new Set(form.getAll('pages').map(String))].filter((p) => PAGES.includes(p));

  // Pictures: a ready-made banner, or a logo to build one from.
  const pics: Record<'banner' | 'logo', File | null> = { banner: null, logo: null };
  for (const k of ['banner', 'logo'] as const) {
    const v = form.get(k);
    if (v && typeof v === 'object' && (v as File).size > 0) {
      const file = v as File;
      if (!TYPES[file.type]) return bad(`The ${k} must be a PNG, JPG or WebP picture.`);
      if (file.size > MAX_BYTES) return bad(`The ${k} picture is too big. Please keep it under 400 KB.`);
      pics[k] = file;
    }
  }
  if (!pics.banner && !pics.logo && !f.headline) return bad('Please upload a banner or a logo, or write a headline.');

  const env = (locals as any).runtime?.env ?? {};
  const refused = await formGuard(request, env, form, f.email);
  if (refused) return refused;
  const gh = contentEnv(env);
  const { key } = stripeEnv(env);
  const base = slugify(f.business) || 'advertiser';
  let id = '';
  let saveError = '';

  if (gh) {
    try {
      const stamp = received.slice(0, 10);
      // Pick a free file name for the entry.
      const entry: Record<string, any> = {
        name: f.business, status: 'unpaid', url: f.url, image: '', logo: '', headline: f.headline || f.business, subline: f.subline,
        alt: pics.banner ? `${f.business}: ${f.headline || 'advert'}` : '', pages: pages.length ? pages : PAGES,
        plan: 'paid', stripeSubscription: '', submittedAt: received,
      };
      for (const k of ['banner', 'logo'] as const) {
        const file = pics[k];
        if (!file) continue;
        const path = `public/images/sponsors/${base}-${k}-${stamp}-${crypto.randomUUID().slice(0, 6)}.${TYPES[file.type]}`;
        await createFile(gh, path, bytesToB64(new Uint8Array(await file.arrayBuffer())), `Advert ${k} from ${f.business} [CI Skip]`);
        entry[k === 'banner' ? 'image' : 'logo'] = path.replace(/^public/, '');
      }
      for (let i = 0; i < 6 && !id; i++) {
        const name = i === 0 ? base : `${base}-${i + 1}`;
        if (await createFile(gh, `src/content/sponsors/${name}.json`, textToB64(JSON.stringify(entry, null, 2) + '\n'), `New advertiser "${f.business}", payment not finished [CI Skip]`)) id = name;
      }
      if (!id) saveError = 'No free file name';
    } catch (err) {
      saveError = String(err).slice(0, 300);
      console.log('Could not save advert to GitHub', saveError);
    }
  }

  const send = leadWebhook(env);
  const lead = {
    kind: 'advert', received, page: request.headers.get('referer') ?? '', ...f, pages: pages.join(', '),
    terms_consent_at: received, marketing_consent_at: f.marketing_consent === 'yes' ? received : '',
    marketing_text: f.marketing_consent === 'yes' ? f.marketing_text : '',
    savedToAdmin: id ? `src/content/sponsors/${id}.json` : '', saveError,
    note: key ? 'Sent on to Stripe to pay. You will hear again once it is paid and waiting for your approval.' : 'Stripe is not set up yet: email them a payment link.',
  };
  if (send) await send(lead).catch(() => null);
  else console.log('ADVERT SIGNUP (no LEAD_WEBHOOK_URL)', lead);

  if (!id && !send) return new Response('Sorry, something went wrong. Please email us instead.', { status: 502 });
  if (!key || !id) return redirect('/advertise/thanks/?pay=later', 303);

  // Monthly subscription at the price in site settings.
  const ad = (site as any).advertising ?? {};
  const pence = Math.round(Number(ad.pricePerMonth ?? 29.99) * 100);
  const origin = new URL(site.siteUrl).origin;
  try {
    const session = await stripe(key, 'POST', 'checkout/sessions', {
      mode: 'subscription',
      customer_email: f.email,
      client_reference_id: id,
      line_items: { 0: { quantity: 1, price_data: {
        currency: ad.currency ?? 'gbp', unit_amount: pence, recurring: { interval: 'month' },
        product_data: { name: `${site.siteName} advert`, description: `Banner advert for ${f.business}. Minimum ${ad.minimumMonths ?? 3} months, then monthly until cancelled.` },
      } } },
      metadata: { sponsor: id, site: site.siteName },
      subscription_data: { metadata: { sponsor: id, site: site.siteName }, description: `${site.siteName} advert: ${f.business}` },
      allow_promotion_codes: 'true',
      success_url: `${origin}/advertise/thanks/?paid=1`,
      cancel_url: `${origin}/advertise/?cancelled=1`,
    });
    return redirect(session.url, 303);
  } catch (err) {
    console.log('Stripe checkout failed', String(err));
    return redirect('/advertise/thanks/?pay=later', 303);
  }
};
