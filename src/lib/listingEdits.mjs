// Changes a business makes to its own listing. They wait in the private KV store until the site owner
// approves them on /admin/updates/, which saves them to the listing file in one commit.
//   acct:e:<listing>      { id, slug, by, at, changes, note, photo }   the newest set replaces the one before
//   acct:p:<listing>:<id> a new photo (JPEG), while it waits
import { gql, b64 } from './listingStatus.mjs';
import { isEmail } from '../../scripts/lib/claim.mjs';

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** The fields a business can change itself. Name, address and categories are asked for in the note, as they move the listing. */
export const FIELDS = {
  tagline: { label: 'One-line summary', max: 120 },
  description: { label: 'About the business', max: 2000 },
  phone: { label: 'Phone', max: 40 },
  email: { label: 'Email', max: 120 },
  website: { label: 'Website', max: 300, url: true },
  facebook: { label: 'Facebook', max: 300, url: true, host: 'facebook.com' },
  instagram: { label: 'Instagram', max: 300, url: true, host: 'instagram.com' },
  twitter: { label: 'X / Twitter', max: 300, url: true, host: ['x.com', 'twitter.com'] },
  linkedin: { label: 'LinkedIn', max: 300, url: true, host: 'linkedin.com' },
  youtube: { label: 'YouTube', max: 300, url: true, host: ['youtube.com', 'youtu.be'] },
};
export const MAX_PHOTO = 1_500_000;
export const EDIT_TTL = 180 * 24 * 60 * 60;
const editKey = (slug) => `acct:e:${slug}`;
const photoKey = (slug, id) => `acct:p:${slug}:${id}`;

export const isJpeg = (b) => b.length > 100 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

const clean = (v, max, lines = false) => {
  const s = String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ');
  return (lines ? s.replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ')).trim().slice(0, max);
};
/** "acme.co.uk" -> "https://acme.co.uk/". Returns null when it isn't a web address on an allowed site. */
export function cleanUrl(v, host) {
  const s = String(v ?? '').trim();
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`);
    if (!/^https?:$/.test(u.protocol) || u.username || u.password || !u.hostname.includes('.')) return null;
    const h = u.hostname.toLowerCase();
    if (host && ![host].flat().some((x) => h === x || h.endsWith(`.${x}`))) return null;
    return u.href;
  } catch { return null; }
}

/** Compares the form with the listing as it is now. Returns { ok, changes, note } with only what differs. */
export function readEdit(input, current) {
  const changes = {};
  for (const [k, f] of Object.entries(FIELDS)) {
    if (!(k in input)) continue;
    let v = clean(input[k], f.max, k === 'description');
    if (v === String(current[k] ?? '').trim()) continue;
    if (v && f.url) {
      v = cleanUrl(v, f.host);
      if (!v) return { ok: false, error: `Please check the ${f.label} link.` };
    }
    if (v && k === 'email' && !isEmail(v)) return { ok: false, error: 'Please check the email address.' };
    if (v && k === 'phone' && v.replace(/\D/g, '').length < 7) return { ok: false, error: 'Please check the phone number.' };
    if (v !== String(current[k] ?? '').trim()) changes[k] = v;
  }
  if (input.hours && typeof input.hours === 'object') {
    const was = current.hours ?? {};
    const hours = Object.fromEntries(DAYS.map((d) => [d, d in input.hours ? clean(input.hours[d], 60) : String(was[d] ?? '')]));
    if (DAYS.some((d) => hours[d] !== String(was[d] ?? '').trim())) changes.hours = hours;
  }
  return { ok: true, changes, note: clean(input.note, 1000, true) };
}

/** Puts approved changes into a listing file's text, keeping Keystatic's layout. */
export function applyEdit(text, changes, { image } = {}) {
  const d = JSON.parse(text);
  for (const [k, v] of Object.entries(changes)) {
    if (k === 'hours') { d.hours = { ...(d.hours ?? {}), ...Object.fromEntries(DAYS.map((day) => [day, v[day] ?? ''])) }; continue; }
    if (!Object.hasOwn(FIELDS, k)) continue;
    d[k] = v;
    if (k === 'email') Object.assign(d, { emailSource: 'owner', emailStatus: '' }); // the monthly check looks at the new address
    if (k === 'website') d.websiteStatus = '';
  }
  if (image) d.image = image;
  return JSON.stringify(d, null, 2) + '\n';
}

/** Keeps a photo until its changes are approved. Returns its id, to send with saveEdit. */
export async function savePhoto(kv, slug, bytes) {
  const id = crypto.randomUUID();
  await kv.put(photoKey(slug, id), bytes, { expirationTtl: EDIT_TTL });
  return id;
}
export async function getPhoto(kv, slug, id) {
  if (!/^[0-9a-f-]{36}$/.test(String(id ?? ''))) return null;
  const b = await kv.get(photoKey(slug, id), 'arrayBuffer');
  return b ? new Uint8Array(b) : null;
}
export async function saveEdit(kv, { slug, by, changes, note, photo }, now = new Date()) {
  const edit = { id: crypto.randomUUID(), slug, by, at: now.toISOString(), changes, note, photo: photo || '' };
  await kv.put(editKey(slug), JSON.stringify(edit), { expirationTtl: EDIT_TTL });
  return edit;
}
export async function getEdit(kv, slug) {
  const raw = await kv.get(editKey(slug));
  return raw ? JSON.parse(raw) : null;
}
export async function dropEdit(kv, edit) {
  await Promise.all([kv.delete(editKey(edit.slug)), edit.photo ? kv.delete(photoKey(edit.slug, edit.photo)) : null]);
}
/** Everything waiting, oldest first. */
export async function listEdits(kv) {
  const out = [];
  let cursor;
  do {
    const page = await kv.list({ prefix: 'acct:e:', cursor });
    out.push(...(await Promise.all(page.keys.map((k) => kv.get(k.name)))).filter(Boolean).map((r) => JSON.parse(r)));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

const bytesB64 = (bytes) => {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

/** Saves approved changes (and photo) to the repository as one commit, with the approver's own GitHub sign-in. */
export async function commitEdit({ token, repo, branch = 'main', edit, photo }) {
  const [owner, name] = repo.split('/');
  const path = `src/content/listings/${edit.slug}.json`;
  const file = photo ? `${edit.slug}-${edit.id.slice(0, 8)}.jpg` : '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const got = await gql(token, 'query($o:String!,$n:String!,$r:String!,$f:String!){repository(owner:$o,name:$n){ref(qualifiedName:$r){target{oid}} file:object(expression:$f){... on Blob{text}}}}',
      { o: owner, n: name, r: `refs/heads/${branch}`, f: `${branch}:${path}` });
    const oid = got.data?.repository?.ref?.target?.oid;
    const text = got.data?.repository?.file?.text;
    if (!oid || text == null) throw new Error(got.errors?.[0]?.message ?? 'Could not read the listing');
    const next = applyEdit(text, edit.changes, { image: photo ? `/images/listings/${file}` : '' });
    if (next === text) return null;
    const additions = [{ path, contents: b64(next) }];
    if (photo) additions.push({ path: `public/images/listings/${file}`, contents: bytesB64(photo) });
    const out = await gql(token, 'mutation($input:CreateCommitOnBranchInput!){createCommitOnBranch(input:$input){commit{oid url}}}', { input: {
      branch: { repositoryNameWithOwner: repo, branchName: branch }, expectedHeadOid: oid,
      message: { headline: `Update ${JSON.parse(next).name} (sent by the business)`, body: [...Object.keys(edit.changes), ...(photo ? ['photo'] : [])].map((k) => `- ${k}`).join('\n') },
      fileChanges: { additions },
    } });
    const commit = out.data?.createCommitOnBranch?.commit;
    if (commit) return commit;
    const msg = out.errors?.[0]?.message ?? 'Could not save';
    if (attempt === 0 && /expected|head|oid/i.test(msg)) continue;
    throw new Error(msg);
  }
}
