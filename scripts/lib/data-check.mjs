// Rules for the weekly listing data check (scripts/data_check.mjs). Plain functions so the tests can use them.
// Two kinds of result:
//  - fixes: safe, mechanical changes written to the listing files (they arrive as a pull request)
//  - suggestions: things a person should look at (sent to Martin's brain to-do list)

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

/** Fixes one listing in place. Returns a list of plain-words changes. */
export function fixListing(d) {
  const changes = [];
  const name = fixName(d.name);
  if (name !== d.name) { changes.push(`name "${d.name}" → "${name}"`); d.name = name; }
  for (const k of Object.keys(d)) {
    if (k === 'name' || typeof d[k] !== 'string') continue;
    const v = fixChars(d[k]);
    if (v !== d[k]) { changes.push(`${k}: odd characters fixed`); d[k] = v; }
  }
  if (d.address && /\s{2,}/.test(d.address)) { d.address = d.address.replace(/\s{2,}/g, ' ').trim(); changes.push('address: extra spaces removed'); }
  return changes;
}

/**
 * Finds duplicates and things to check. listings: [{ id, data }] (live ones).
 * Returns { duplicates: [{ keep, hide: [ids] }], suggestions: [{ key, kind, title, body, ids }] }.
 */
export function findProblems(listings, opts = {}) {
  const duplicates = [];
  const suggestions = [];
  const live = listings.filter((l) => l.data.status === 'live');

  // Exact duplicates: same name and same address.
  const byNameAddr = new Map();
  for (const l of live) {
    if (!l.data.address) continue;
    const k = `${norm(l.data.name)}|${norm(l.data.address)}`;
    byNameAddr.set(k, [...(byNameAddr.get(k) ?? []), l]);
  }
  const hidden = new Set();
  for (const group of byNameAddr.values()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((a, b) => weight(b.id, b.data) - weight(a.id, a.data));
    const [keep, ...rest] = sorted;
    const hide = rest.filter((l) => !l.data.claimed).map((l) => l.id);
    if (hide.length) duplicates.push({ keep: keep.id, hide });
    hide.forEach((id) => hidden.add(id));
    const claimedRest = rest.filter((l) => l.data.claimed);
    if (claimedRest.length) suggestions.push({
      key: `dup:${[keep.id, ...claimedRest.map((l) => l.id)].sort().join('+')}`, kind: 'duplicate',
      title: `Duplicate listing: ${keep.data.name}`, ids: [keep.id, ...claimedRest.map((l) => l.id)],
      body: 'These listings have the same name and address, and more than one is claimed, so neither was hidden automatically. Keep one and hide the other.',
    });
  }

  // Possible duplicates: same name and postcode, different address wording.
  const byNamePc = new Map();
  for (const l of live) {
    if (hidden.has(l.id) || !l.data.postcode) continue;
    const k = `${norm(l.data.name)}|${norm(l.data.postcode)}`;
    byNamePc.set(k, [...(byNamePc.get(k) ?? []), l]);
  }
  for (const group of byNamePc.values()) {
    if (group.length < 2) continue;
    const ids = group.map((l) => l.id).sort();
    suggestions.push({
      key: `maybe-dup:${ids.join('+')}`, kind: 'duplicate', ids,
      title: `Possible duplicate: ${group[0].data.name} (${group[0].data.postcode})`,
      body: 'Same name and postcode, but the addresses are written differently. If they are the same place, hide one and set "Duplicate of" to the other.',
    });
  }

  for (const l of live) {
    if (hidden.has(l.id)) continue;
    const d = l.data;
    if (!/^[a-z0-9-]+$/.test(l.id)) suggestions.push({
      key: `slug:${l.id}`, kind: 'web-address', ids: [l.id],
      title: `Broken web address for ${d.name}`,
      body: `The page address contains odd characters (${l.id}). Ask Claude to rename the listing file and add a redirect from the old address.`,
    });
    if ((d.name.match(/[\w.] {2}\w/g) ?? []).length > 1) suggestions.push({
      key: `name:${l.id}`, kind: 'name', ids: [l.id],
      title: `Check the name: ${d.name.replace(/\s{2,}/g, ' … ')}`,
      body: `The import lost some characters from "${d.name}" (shown as …), probably "&". Correct the name.`,
    });
    const digits = String(d.phone ?? '').replace(/\D/g, '');
    if (d.phone && !(digits.length === 12 && digits.startsWith('44')) && !(digits.length === 11 && digits.startsWith('0'))) suggestions.push({
      key: `phone:${l.id}:${digits}`, kind: 'phone', ids: [l.id],
      title: `Incomplete phone number: ${d.name}`,
      body: `The phone number "${d.phone}" is not a full UK number. Find the right one or remove it.`,
    });
    if (d.websiteStatus === 'dead' || d.websiteStatus === 'parked') suggestions.push({
      key: `site:${l.id}:${d.websiteStatus}`, kind: 'closed?', ids: [l.id],
      title: `Website ${d.websiteStatus === 'dead' ? 'gone' : 'parked'}: ${d.name}`,
      body: `Their website (${d.website ?? ''}) no longer works. The business may have closed or moved. Check, then set the listing to Closed, or remove the website.`,
    });
  }
  const order = { duplicate: 0, 'web-address': 1, name: 2, phone: 3, 'closed?': 4 };
  suggestions.sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9) || a.key.localeCompare(b.key));
  return { duplicates, suggestions };
}
