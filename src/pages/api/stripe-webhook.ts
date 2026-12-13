import type { APIRoute } from 'astro';
import { site } from '../../lib/site';
import { leadWebhook } from '../../lib/leadWebhook';
import { contentEnv, updateJson } from '../../lib/githubContent';
import { stripeEnv, stripe, verifyStripeSignature, addMonths, londonDate } from '../../lib/stripe';

export const prerender = false;

// Stripe tells us here when an advert is paid for, changed or cancelled, so nobody has to do it by hand.
// Add this address as a webhook endpoint in Stripe (Developers → Webhooks) with these events:
//   checkout.session.completed, customer.subscription.updated, customer.subscription.deleted
// and put its signing secret in STRIPE_WEBHOOK_SECRET.
//
// - Paid: the banner becomes "Paid, waiting for your approval" and the owner gets a note via LEAD_WEBHOOK_URL.
// - Cancelled inside the minimum term: the cancellation is moved to the end of the minimum term.
// - Cancelled or unpaid: the banner gets an end date (shown until then), or is set to "Ended" once it has stopped.

const sponsorPath = (id: string) => `src/content/sponsors/${id.replace(/[^a-z0-9-]/g, '')}.json`;

export const POST: APIRoute = async ({ request, locals }) => {
  const env = (locals as any).runtime?.env ?? {};
  const { key, webhookSecret } = stripeEnv(env);
  const body = await request.text();
  if (!key || !webhookSecret || !(await verifyStripeSignature(body, request.headers.get('stripe-signature'), webhookSecret))) {
    return new Response('Bad signature', { status: 400 });
  }
  const event = JSON.parse(body);
  const obj = event.data?.object ?? {};
  const id: string = obj.metadata?.sponsor ?? '';
  // One Stripe account may serve several town sites: only handle our own adverts.
  if (!id || (obj.metadata?.site && obj.metadata.site !== site.siteName)) return new Response('Ignored', { status: 200 });

  const gh = contentEnv(env);
  if (!gh) return new Response('GITHUB_CONTENT_TOKEN not set', { status: 500 }); // Stripe retries for 3 days
  const send = leadWebhook(env);
  const ad = (site as any).advertising ?? {};
  const minMonths = Number(ad.minimumMonths ?? 3);
  const path = sponsorPath(id);

  try {
    if (event.type === 'checkout.session.completed' && obj.mode === 'subscription') {
      await updateJson(gh, path, (d) => ({
        ...d, status: d.status === 'unpaid' ? 'pending' : d.status, plan: 'paid', stripeSubscription: String(obj.subscription ?? ''),
      }), `Advertiser "${id}" paid, waiting for approval [CI Skip]`);
      if (send) await send({
        kind: 'advert-paid', sponsor: id, email: obj.customer_details?.email ?? obj.customer_email ?? '',
        note: `New paid advert waiting for your approval: ${new URL(site.siteUrl).origin}/keystatic/branch/${gh.branch}/collection/sponsors/item/${id}`,
      }).catch(() => null);
    }

    if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') {
      const sub = obj;
      const minEnd = addMonths(Number(sub.start_date ?? sub.created), minMonths);
      // Enforce the minimum term: a cancellation before it ends is moved to the end of the minimum term.
      if (event.type === 'customer.subscription.updated' && sub.status === 'active') {
        const endsAt: number | null = sub.cancel_at ?? (sub.cancel_at_period_end ? (sub.items?.data?.[0]?.current_period_end ?? sub.current_period_end) : null);
        if (endsAt && endsAt < minEnd - 3600) {
          await stripe(key, 'POST', `subscriptions/${sub.id}`, { cancel_at_period_end: 'false', cancel_at: minEnd, proration_behavior: 'none' });
          return new Response('Moved cancellation to the end of the minimum term', { status: 200 });
        }
      }
      const ended = event.type === 'customer.subscription.deleted' || ['canceled', 'unpaid', 'incomplete_expired'].includes(sub.status);
      const endsAt: number | null = sub.cancel_at ?? (sub.cancel_at_period_end ? (sub.items?.data?.[0]?.current_period_end ?? sub.current_period_end) : null);
      if (ended) {
        // Without [CI Skip], so the site rebuilds and the banner goes.
        await updateJson(gh, path, (d) => ({ ...d, status: 'ended', endDate: londonDate(Date.now() / 1000) }), `Advert "${id}" ended`);
      } else if (endsAt) {
        // Cancelled for a future date: keep showing until then. The page hides it after the date even before a rebuild.
        await updateJson(gh, path, (d) => ({ ...d, endDate: londonDate(endsAt - 1) }), `Advert "${id}" cancelled, ends ${londonDate(endsAt - 1)}`);
      } else if (sub.status === 'active') {
        // Cancellation withdrawn: clear the end date.
        await updateJson(gh, path, (d) => (d.endDate ? { ...d, endDate: null } : d), `Advert "${id}" renewed`);
      }
    }
  } catch (err) {
    console.log('Stripe webhook failed', String(err));
    return new Response('Failed, please retry', { status: 500 });
  }
  return new Response('OK', { status: 200 });
};
