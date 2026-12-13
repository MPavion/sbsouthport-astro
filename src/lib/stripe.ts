// Minimal Stripe calls for self-serve advertising, using Stripe's REST API directly
// (no SDK, so it runs on Cloudflare without extra packages).
// Settings (Cloudflare → Pages project → Settings → Variables and secrets):
//   STRIPE_SECRET_KEY      sk_live_... (or a restricted key with Checkout Sessions and Subscriptions write)
//   STRIPE_WEBHOOK_SECRET  whsec_... from the webhook endpoint https://<site>/api/stripe-webhook/
//   STRIPE_PORTAL_URL      optional: the customer portal login link, so advertisers can update their card or cancel

export function stripeEnv(env: Record<string, any>) {
  const key: string | undefined = env.STRIPE_SECRET_KEY ?? import.meta.env.STRIPE_SECRET_KEY;
  const webhookSecret: string | undefined = env.STRIPE_WEBHOOK_SECRET ?? import.meta.env.STRIPE_WEBHOOK_SECRET;
  return { key, webhookSecret };
}

/** Turn nested objects into Stripe's form encoding: a[b][0][c]=... */
function encode(obj: Record<string, any>, prefix = '', out: string[] = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const name = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') encode(v, name, out);
    else out.push(`${encodeURIComponent(name)}=${encodeURIComponent(String(v))}`);
  }
  return out.join('&');
}

export async function stripe(key: string, method: 'GET' | 'POST', path: string, body?: Record<string, any>) {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body ? encode(body) : undefined,
  });
  const data = (await res.json()) as any;
  if (!res.ok) throw new Error(`Stripe ${res.status}: ${data?.error?.message ?? 'error'}`);
  return data;
}

/** Check the Stripe-Signature header (HMAC-SHA256 of "timestamp.body"), allowing 5 minutes of clock drift. */
export async function verifyStripeSignature(body: string, header: string | null, secret: string) {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=') as [string, string]).filter((p) => p[0] === 't'));
  const t = parts.t;
  const sigs = header.split(',').filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(`${t}.${body}`)));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
  return sigs.some((s) => s.length === hex.length && [...s].reduce((d, c, i) => d | (c.charCodeAt(0) ^ hex.charCodeAt(i)), 0) === 0);
}

/** The same day N months later (clamped to the month's last day), as a Unix timestamp. */
export function addMonths(unix: number, months: number) {
  const d = new Date(unix * 1000);
  const day = d.getUTCDate();
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1, d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(day, last));
  return Math.floor(t.getTime() / 1000);
}

export const londonDate = (unix: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date(unix * 1000));
