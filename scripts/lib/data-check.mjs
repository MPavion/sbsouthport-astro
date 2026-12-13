// Rules for the weekly listing data check (scripts/data_check.mjs). Plain functions so the tests can use them.
// Every fix is applied automatically and logged in src/data/data-check-log.json, where the admin
// can undo it (Directory > Data check log).

// Windows-1252 characters that the 2024 import stored as C1 control codes (\x92 instead of ’).
const CP1252 = {
  0x80: '€', 0x82: '‚', 0x83: 'ƒ', 0x84: '„', 0x85: '…', 0x86: '†', 0x87: '‡', 0x88: 'ˆ', 0x89: '‰',
  0x8a: 'Š', 0x8b: '‹', 0x8c: 'Œ', 0x8e: 'Ž', 0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x95: '•',
  0x96: '–', 0x97: '—', 0x98: '˜', 0x99: '™', 0x9a: 'š', 0x9b: '›', 0x9c: 'œ', 0x9e: 'ž', 0x9f: 'Ÿ',
};

/** Replaces C1 control codes with the Windows-1252 character they stood for; drops other control codes. */
export function fixChars(s) {
  return s
    .replace(/[\u0080-\u009f]/g, (c) => CP1252[c.charCodeAt(0)] ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f�]/g, '');
}

/**
 * Tidies a business name. The import dropped "&" and left two spaces ("Plumbing  Heating"),
 * so a double space between words becomes " & " (not in names with a comma, which are usually
 * descriptions such as "Ainsley  Dale, Sand Lizards Mural", and not when there are two gaps, where
 * the lost character is less certain). Otherwise spaces are collapsed.
 */
export function fixName(name) {
  let n = fixChars(name).trim();
  const gaps = n.match(/[\w.] {2}\w/g) ?? [];
  if (gaps.length > 1) return n; // left as it is and listed for a person to check
  if (gaps.length === 1 && !n.includes(',')) n = n.replace(/([\w.]) {2}(\w)/, '$1 & $2');
  return n.replace(/\s{2,}/g, ' ');
}

export const norm = (s) => String(s ?? '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');

/** How much a listing holds, to choose which of two duplicates to keep. */
function weight(id, d) {
  const filled = ['phone', 'email', 'website', 'description', 'companyNumber', 'image'].filter((k) => d[k]).length;
  const hours = Object.values(d.hours ?? {}).some(Boolean) ? 1 : 0;
  return (d.claimed ? 100 : 0) + (d.featured ? 50 : 0) + filled * 2 + hours - id.length / 1000;
}

/** Safe text fixes for one listing: [{ field, after, reason }]. Does not change the listing. */
export function textFixes(d) {
  const out = [];
  const name = fixName(d.name);
  if (name !== d.name) out.push({ field: 'name', after: name, reason: 'Characters lost in the 2024 import' });
  for (const k of Object.keys(d)) {
    if (k === 'name' || typeof d[k] !== 'string') continue;
    let v = fixChars(d[k]);
    if (k === 'address') v = v.replace(/\s{2,}/g, ' ').trim();
    if (v !== d[k]) out.push({ field: k, after: v, reason: 'Odd characters from the 2024 import' });
  }
  return out;
}

/**
 * Finds problems that can be fixed without a person. listings: [{ id, data }].
 * Returns [{ id, set: { field: value }, reason }]:
 *  - duplicates (same name and address, or same name and postcode): the fuller listing is kept,
 *    the others hidden with duplicateOf set (their pages redirect to it); claimed listings are never hidden
 *  - phone numbers that aren't a full UK number: removed
 *  - websites found dead or parked by the monthly enrichment: link removed
 */
export function findFixes(listings) {
  const fixes = [];
  const live = listings.filter((l) => l.data.status === 'live');
  const hidden = new Set();
  const dedupe = (keyOf, why) => {
    const groups = new Map();
    for (const l of live) {
      if (hidden.has(l.id)) continue;
      const k = keyOf(l.data);
      if (k) groups.set(k, [...(groups.get(k) ?? []), l]);
    }
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      const [keep, ...rest] = [...group].sort((a, b) => weight(b.id, b.data) - weight(a.id, a.data));
      for (const l of rest.filter((x) => !x.data.claimed)) {
        hidden.add(l.id);
        fixes.push({ id: l.id, set: { status: 'hidden', duplicateOf: keep.id }, reason: `Duplicate of ${keep.id} (${why})` });
      }
    }
  };
  dedupe((d) => d.address && `${norm(d.name)}|${norm(d.address)}`, 'same name and address');
  dedupe((d) => d.postcode && `${norm(d.name)}|${norm(d.postcode)}`, 'same name and postcode');
  for (const l of live) {
    if (hidden.has(l.id)) continue;
    const d = l.data;
    const digits = String(d.phone ?? '').replace(/\D/g, '');
    if (d.phone && !(digits.length === 12 && digits.startsWith('44')) && !(digits.length === 11 && digits.startsWith('0'))) {
      fixes.push({ id: l.id, set: { phone: '' }, reason: 'Phone number incomplete' });
    }
    if (d.website && (d.websiteStatus === 'dead' || d.websiteStatus === 'parked')) {
      fixes.push({ id: l.id, set: { website: '' }, reason: `Website ${d.websiteStatus === 'dead' ? 'no longer works' : 'is a parked domain'}` });
    }
  }
  return fixes;
}
