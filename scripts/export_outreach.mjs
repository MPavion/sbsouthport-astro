// Writes outreach.csv for import into Martin's Leads, split by organisation type for PECR:
//  group "full-campaign"  = incorporated (company, LLP, CIC, co-op, charitable company/CIO)
//  group "listing-check"  = sole traders, partnerships or not found: one no-pitch "is your listing correct?" email only
// claim_url goes in the email so the owner lands straight on their own claim page; claimed=yes means they already did.
// vat / vat_number: see vatFor below. Use vat=none-found to pick businesses for the free-listing offer.
// Listings whose owner ticked the marketing box on a form should be added to Martin's Leads from the form records instead.
import fs from 'node:fs';
import path from 'node:path';
import { site } from './lib/site.mjs';
const DIR = 'src/content/listings';
const cats = Object.fromEntries(fs.readdirSync('src/content/categories').map((f) => [f.replace('.json', ''), JSON.parse(fs.readFileSync('src/content/categories/' + f, 'utf8')).name]));
const cols = ['group', 'company_name', 'contact_name', 'contact_role', 'contact_source', 'email', 'email_status', 'website', 'phone', 'mobile', 'extra_phones', 'call_note', 'facebook', 'instagram', 'linkedin', 'address', 'postcode', 'company_number', 'organisation_type', 'category', 'contact_form_url', 'listing_url', 'claim_url', 'claimed', 'vat', 'vat_number'];
// Calls: every number must be screened against the TPS/CTPS first. A sole trader's or partner's mobile is personal data.
const callNote = (d, group) => {
  if (!d.phone && !d.mobile && !d.extraPhones) return '';
  return group === 'full-campaign' ? 'Screen against CTPS before calling' : 'Screen against TPS before calling; mobile is personal data (sole trader/partnership)';
};
// vat: registered = number on their website (confirmed with HMRC when checked); none-found = website read, no number shown
// (likely below the VAT threshold, but not proof); not-at-hmrc = number shown but HMRC doesn't know it; unknown = not checked / no website.
const vatFor = (d) => ({ registered: 'registered', 'number-on-website': 'registered', 'none-found': 'none-found', 'not-at-hmrc': 'not-at-hmrc' })[d.vatStatus] ?? 'unknown';
const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const rows = [cols.join(',')];
for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.json')).sort()) {
  const d = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
  if (d.status !== 'live' || !d.email || d.emailStatus === 'invalid') continue;
  const group = ['company', 'cic', 'coop', 'charity'].includes(d.organisationType) ? 'full-campaign' : 'listing-check';
  rows.push([group, d.name, d.contactName, d.contactRole, d.contactSource, d.email, d.emailStatus, d.website, d.phone, d.mobile, d.extraPhones, callNote(d, group), d.facebook, d.instagram, d.linkedin, d.address, d.postcode, d.companyNumber, d.organisationType ?? 'unchecked',
    (d.categories ?? []).map((c) => cats[c] ?? c).join('; '), d.contactFormUrl, `${site.siteUrl}/listing/${f.replace('.json', '')}/`, `${site.siteUrl}/claim/${f.replace('.json', '')}/`, d.claimed ? 'yes' : 'no', vatFor(d), d.vatNumber].map(q).join(','));
}
fs.writeFileSync('outreach.csv', rows.join('\n') + '\n');
console.log(`outreach.csv: ${rows.length - 1} businesses with a usable email`);
