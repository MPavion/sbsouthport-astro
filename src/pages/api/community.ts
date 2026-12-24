import type { APIRoute } from 'astro';
import { site } from '../../lib/site';
import { slugify, EVENT_CATEGORIES, REPEAT_OPTIONS, AUDIENCES } from '../../lib/recurrence.mjs';
import { leadWebhook } from '../../lib/leadWebhook';
import { formGuard } from '../../lib/formGuard';

export const prerender = false;

// Receives the What's On event and Community group forms.
// 1. Sends the whole submission (with the private submitter details and consent record) to LEAD_WEBHOOK_URL.
// 2. If GITHUB_CONTENT_TOKEN is set, also saves the entry to the repository as "Waiting for approval",
//    so it appears in the admin (Keystatic) ready to check and set Live. Submitter name and email are never saved there.
const FIELDS = ['kind', 'title', 'group_name', 'category', 'summary', 'description', 'date', 'repeat', 'start_time', 'end_time', 'repeat_until', 'cost', 'meets', 'venue', 'address', 'postcode', 'website', 'facebook', 'public_email', 'public_phone', 'also_group', 'name', 'email', 'message', 'publish_consent', 'publish_text', 'terms_consent', 'terms_text', 'marketing_consent', 'marketing_text', 'consent_version'];

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const isTime = (s: string) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(s);
const isUrl = (s: string) => /^https?:\/\/[^\s]+$/i.test(s);
const bad = (msg: string) => new Response(msg + ' Please go back and try again.', { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const form = await request.formData();
  if (form.get('company_website')) return redirect('/thanks/', 303); // honeypot
  const started = Number(form.get('started') || 0);
  if (started && Date.now() - started < 4000) return redirect('/thanks/', 303); // filled in too fast: a bot

  const received = new Date().toISOString();
  const f: Record<string, string> = { received, page: request.headers.get('referer') ?? '' };
  for (const k of FIELDS) f[k] = String(form.get(k) ?? '').slice(0, k === 'description' ? 2000 : 300).trim();
  f.kind = f.kind === 'group' ? 'group' : 'event';

  if (!f.name || !f.email) return bad('Please fill in your name and email.');
  if (!f.group_name) return bad('Please give the group or organiser name.');
  if (f.terms_consent !== 'yes' || f.publish_consent !== 'yes') return bad('Please tick both boxes so we can show your listing.');
  if (f.kind === 'event') {
    if (!f.title) return bad('Please give the event a name.');
    if (!isDate(f.date)) return bad('Please give the date.');
    if (f.start_time && !isTime(f.start_time)) return bad('Please give the start time as HH:MM.');
    if (f.end_time && !isTime(f.end_time)) return bad('Please give the end time as HH:MM.');
  }
  const audience = [...new Set(form.getAll('audience').map(String))].filter((v) => AUDIENCES.some((a) => a.value === v));
  f.audience = audience.join(', ');
  for (const k of ['website', 'facebook']) if (f[k] && !isUrl(f[k])) f[k] = '';
  if (!EVENT_CATEGORIES.some((c) => c.value === f.category)) f.category = 'other';
  if (!REPEAT_OPTIONS.some((o) => o.value === f.repeat)) f.repeat = 'none';
  if (!isDate(f.repeat_until)) f.repeat_until = '';

  // Consent record: what was agreed, when, and the exact wording shown.
  f.terms_consent_at = received;
  f.publish_consent_at = received;
  f.marketing_consent = f.marketing_consent === 'yes' ? 'yes' : 'no';
  f.marketing_consent_at = f.marketing_consent === 'yes' ? received : '';
  if (f.marketing_consent !== 'yes') f.marketing_text = '';

  // Entries in the same shape as the admin saves them. No submitter name or email.
  const groupSlug = slugify(f.group_name);
  const group = f.kind === 'group' || f.also_group === 'yes' ? {
    name: f.group_name, status: 'pending', category: f.category, audience, summary: f.kind === 'group' ? f.summary : '',
    description: f.kind === 'group' ? f.description : '', meets: f.meets, venue: f.venue, address: f.address, postcode: f.postcode,
    website: f.kind === 'group' ? f.website : '', facebook: f.facebook, contactEmail: f.public_email, contactPhone: f.public_phone,
    source: 'submitted', submittedAt: received,
  } : null;
  const event = f.kind === 'event' ? {
    title: f.title, status: 'pending', group: group ? groupSlug : null, organiser: f.group_name, category: f.category, audience,
    summary: f.summary, description: f.description, date: f.date, startTime: f.start_time, endTime: f.end_time,
    repeat: f.repeat, repeatUntil: f.repeat === 'none' ? null : f.repeat_until || null, skipDates: [],
    venue: f.venue, address: f.address, postcode: f.postcode, cost: f.cost, website: f.website,
    contactEmail: f.public_email, contactPhone: f.public_phone, source: 'submitted', submittedAt: received,
  } : null;

  const env = (locals as any).runtime?.env ?? {};
  const refused = await formGuard(request, env, form, f.email);
  if (refused) return refused;
  const send = leadWebhook(env);
  const token = env.GITHUB_CONTENT_TOKEN ?? import.meta.env.GITHUB_CONTENT_TOKEN;
  const branch = env.GITHUB_CONTENT_BRANCH ?? import.meta.env.GITHUB_CONTENT_BRANCH ?? 'main';

  const saved: string[] = [];
  let saveError = '';
  if (token) {
    try {
      if (group) saved.push(await saveEntry(token, branch, 'src/content/groups', groupSlug, group, `group "${f.group_name}"`));
      if (event) saved.push(await saveEntry(token, branch, 'src/content/events', slugify(f.title), event, `event "${f.title}"`));
    } catch (err) {
      saveError = String(err).slice(0, 300);
      console.log('Could not save community entry to GitHub', saveError);
    }
  }

  const lead = { ...f, entries: { event, group }, savedToAdmin: saved, saveError };
  if (send) {
    const res = await send(lead).catch(() => null);
    if (!res?.ok && !saved.length) return new Response('Sorry, something went wrong. Please email us instead.', { status: 502 });
  } else if (!saved.length) {
    console.log('COMMUNITY SUBMISSION (no LEAD_WEBHOOK_URL or GITHUB_CONTENT_TOKEN set)', lead);
  }
  return redirect('/whats-on/thanks/', 303);
};

function b64(s: string) {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** Create src/content/<dir>/<slug>.json without overwriting anything. Returns the path used. */
async function saveEntry(token: string, branch: string, dir: string, slug: string, data: object, what: string) {
  const api = `https://api.github.com/repos/${site.githubRepo}/contents/`;
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'sb-directory-forms', 'X-GitHub-Api-Version': '2022-11-28' };
  for (let i = 0; i < 5; i++) {
    const name = i === 0 ? slug : `${slug}-${i + 1}`;
    const path = `${dir}/${name}.json`;
    const res = await fetch(api + path, {
      method: 'PUT',
      headers,
      // [CI Skip] stops Cloudflare rebuilding the site for an entry that isn't live yet.
      body: JSON.stringify({ message: `New ${what} waiting for approval [CI Skip]`, content: b64(JSON.stringify(data, null, 2) + '\n'), branch }),
    });
    if (res.ok) return path;
    if (res.status !== 422) throw new Error(`GitHub ${res.status}: ${await res.text()}`); // 422 = file exists, try the next name
  }
  throw new Error('No free file name');
}
