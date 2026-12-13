// Writes src/data/message-recipients.json: the businesses that can be sent a message through
// the site (slug → name, email, phone, contact form). Only the /api/message endpoint reads it,
// so email addresses are never put in a page. Runs before every dev and build.
import fs from 'node:fs';
import path from 'node:path';
import { slug } from 'github-slugger';
import { canMessage } from '../src/lib/messaging.mjs';

const dir = 'src/content/listings';
const out = 'src/data/message-recipients.json';
const recipients = {};
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  if (!canMessage(d)) continue;
  // Same id Astro's glob loader gives the entry (github-slugger on the file name), so it matches listing.id.
  recipients[d.slug || slug(f.slice(0, -5))] = { name: d.name, email: d.email.trim(), phone: d.phone || d.mobile || '', contactFormUrl: d.contactFormUrl || '' };
}
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(recipients) + '\n');
console.log(`message-recipients: ${Object.keys(recipients).length} businesses can be messaged`);
