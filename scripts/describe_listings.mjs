// Daily job (.github/workflows/describe-listings.yml): writes one plain line saying what a business does,
// from the words on its own website, using Cloudflare Workers AI (free daily allowance).
// - Only listings that are live, unclaimed, have no description yet, and have a website.
// - Nothing is invented: if the site doesn't say what the business does, the listing is left alone.
// - Each line is logged in the data check log (admin: Directory > Data check log). Ticking Undo there
//   removes it on the next data check, and this job never writes one for that listing again.
// Needs secrets CF_ACCOUNT_ID and CF_AI_TOKEN (a Cloudflare API token with Workers AI permission).
// Run by hand: CF_ACCOUNT_ID=... CF_AI_TOKEN=... node scripts/describe_listings.mjs [limit]
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { websiteText, cleanLine, PROMPT } from './lib/describe.mjs';
import { isPublicHttpUrl, PARKED } from './lib/enrich-core.mjs';

const root = new URL('../', import.meta.url).pathname;
const site = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
const listDir = join(root, 'src/content/listings');
const catDir = join(root, 'src/content/categories');
const logPath = join(root, 'src/data/data-check-log.json');
const triedPath = join(root, 'src/data/describe-tried.json');
const today = new Date().toISOString().slice(0, 10);
const LIMIT = Number(process.argv[2] ?? process.env.DESCRIBE_LIMIT ?? 300);
const RETRY_DAYS = 90;
const MODEL = '@cf/meta/llama-3.1-8b-instruct-fp8-fast';
const UA = `Mozilla/5.0 (compatible; ${site.siteName.replace(/\W/g, '')}Bot/1.0; +${site.siteUrl}/about/)`;
const { CF_ACCOUNT_ID, CF_AI_TOKEN } = process.env;
if (!CF_ACCOUNT_ID || !CF_AI_TOKEN) { console.log('CF_ACCOUNT_ID or CF_AI_TOKEN not set, nothing to do.'); process.exit(0); }

const cats = Object.fromEntries(readdirSync(catDir).filter((f) => f.endsWith('.json'))
  .map((f) => [f.slice(0, -5), JSON.parse(readFileSync(join(catDir, f), 'utf8')).name]));
const log = existsSync(logPath) ? JSON.parse(readFileSync(logPath, 'utf8')) : { entries: [] };
const blocked = new Set(log.entries.filter((e) => e.undo && e.field === 'description').map((e) => e.listing));
const tried = existsSync(triedPath) ? JSON.parse(readFileSync(triedPath, 'utf8')) : {};
const daysSince = (d) => (Date.now() - Date.parse(d)) / 864e5;

const todo = readdirSync(listDir).filter((f) => f.endsWith('.json')).map((f) => {
  const id = f.slice(0, -5);
  return { id, file: join(listDir, f), data: JSON.parse(readFileSync(join(listDir, f), 'utf8')) };
}).filter(({ id, data: d }) => d.status === 'live' && !d.claimed && !String(d.description ?? '').trim() && d.website &&
  isPublicHttpUrl(d.website) && !blocked.has(id) && !(tried[id] && daysSince(tried[id]) < RETRY_DAYS))
  .slice(0, LIMIT);

async function page(url) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html' }, redirect: 'follow', signal: AbortSignal.timeout(15000) });
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('html')) return '';
    const html = (await r.text()).slice(0, 600_000);
    return PARKED.test(html) ? '' : html;
  } catch { return ''; }
}

let aiCalls = 0, stopAi = false;
async function ask(messages) {
  if (stopAi) return '';
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/ai/run/${MODEL}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${CF_AI_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, max_tokens: 60, temperature: 0.2 }),
    signal: AbortSignal.timeout(30000),
  }).catch(() => null);
  aiCalls++;
  if (!r) return '';
  if (r.status === 429 || r.status === 401 || r.status === 403) { stopAi = true; console.log(`Workers AI said ${r.status}; stopping for today.`); return ''; }
  const j = await r.json().catch(() => null);
  return j?.result?.response ?? '';
}

const added = [];
let noText = 0, rejected = 0;
async function one(l) {
  const d = l.data;
  const text = websiteText(await page(d.website));
  if (stopAi) return;
  tried[l.id] = today;
  if (!text) { noText++; return; }
  const category = (d.categories ?? []).filter(Boolean).map((c) => cats[c] ?? c).slice(0, 2).join(', ');
  const line = cleanLine(await ask(PROMPT(d.name, category, text)), d.name);
  if (stopAi) { delete tried[l.id]; return; }
  if (!line) { rejected++; return; }
  d.description = line;
  writeFileSync(l.file, JSON.stringify(d, null, 2) + '\n');
  added.push({ date: today, listing: l.id, name: d.name, field: 'description', before: '', after: line,
    reason: 'Written by AI from the business’s own website', undo: false });
}

for (let i = 0; i < todo.length && !stopAi; i += 6) await Promise.all(todo.slice(i, i + 6).map(one));

log.entries = [...added, ...log.entries].slice(0, 4000);
writeFileSync(logPath, JSON.stringify(log, null, 2) + '\n');
writeFileSync(triedPath, JSON.stringify(Object.fromEntries(Object.entries(tried).sort()), null, 0) + '\n');
const summary = `Descriptions ${today}: ${added.length} written, ${noText} sites said too little, ${rejected} answers not used, ${aiCalls} AI calls, ${todo.length} listings checked.`;
writeFileSync(join(root, 'describe-summary.md'), summary + '\n');
console.log(summary);
