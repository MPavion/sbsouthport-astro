// Makes the same change to many listings in one commit, for the tick boxes on the admin business table
// (/admin/businesses/). It uses the admin's own GitHub sign-in (the Keystatic cookie), so no extra
// secret is needed, and GitHub's GraphQL API, so a whole batch is three requests: read the branch,
// read the files, write one commit. One commit means one rebuild.

export const STATUSES = ['live', 'hidden', 'closed'];
export const MAX_BATCH = 100;
const DIR = 'src/content/listings/';

/**
 * What can be changed for many listings at once: details where the same value makes sense for several
 * businesses. Left out on purpose: anything different for each business (name, contact details, words,
 * hours, photo), and Claimed, the old-photo OK and "registered office only", which each need their own check.
 */
export const BULK_FIELDS = {
  status: { type: 'status', label: 'Status' },
  categories: { type: 'categories', label: 'Categories' },
  featured: { type: 'yesno', label: 'Featured on home page' },
  paidUntil: { type: 'date', label: 'Paid listing until', clear: true },
  messagesOptOut: { type: 'yesno', label: 'No messages from visitors' },
  soleTrader: { type: 'yesno', label: 'Small trader badge' },
  publicPlace: { type: 'yesno', label: 'Public place, not a business' },
  lastChecked: { type: 'date', label: 'Last checked' },
};
const OPS = ['add', 'remove', 'replace'];

const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);

/** Checks a change from the page: { field, value, op }. Returns what is wrong with it, or ''. `categories` = ids that exist and aren't merged. */
export function changeError(change, categories) {
  const f = Object.hasOwn(BULK_FIELDS, change?.field ?? '') ? BULK_FIELDS[change.field] : null;
  if (!f) return 'That detail can\'t be changed in bulk.';
  const v = change.value;
  if (f.type === 'status') return STATUSES.includes(v) ? '' : 'Unknown status.';
  if (f.type === 'yesno') return typeof v === 'boolean' ? '' : 'Choose yes or no.';
  if (f.type === 'date') return isDate(v) || (f.clear && v === '') ? '' : 'Choose a date.';
  if (!OPS.includes(change.op)) return 'Choose add, remove or replace.';
  if (typeof v !== 'string' || !v) return 'Choose a category.';
  // A category that was merged or deleted can still be taken off a listing, but not put on one.
  return change.op === 'remove' || categories.has(v) ? '' : 'That category is no longer in use.';
}

/** Today's date in the UK, as YYYY-MM-DD. */
const ukToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/London' });

/**
 * Makes the change in a listing file's JSON text, keeping Keystatic's layout (2 spaces, newline at end).
 * Returns { text } when something changed, {} when it was already so, or { skipped: true } when it
 * would take away the listing's only category (it would then be on no category page).
 */
export function applyChange(text, { field, value, op }, today = ukToday()) {
  const d = JSON.parse(text);
  if (field === 'categories') {
    const was = (d.categories ?? []).filter(Boolean);
    const next = op === 'replace' ? [value] : op === 'add' ? [...new Set([...was, value])] : was.filter((c) => c !== value);
    if (next.length === was.length && next.every((c, i) => c === was[i])) return {};
    if (!next.length) return { skipped: true };
    d.categories = next;
  } else if (BULK_FIELDS[field].type === 'yesno') {
    if (!!d[field] === value) return {};
    d[field] = value;
  } else {
    if ((d[field] ?? '') === value) return {};
    if (value === '') delete d[field]; // Keystatic leaves an empty date out of the file
    else d[field] = value;
    // A business that asked to be listed gets its "Went live on" date the first time only.
    if (field === 'status' && value === 'live' && d.source === 'owner' && !d.addedAt) d.addedAt = today;
  }
  return { text: JSON.stringify(d, null, 2) + '\n' };
}

/** The first line of the commit message, e.g. "Set 3 listings to Live (admin table)". */
export function headline({ field, value, op }, n) {
  const many = `${n} listing${n === 1 ? '' : 's'}`;
  if (field === 'status') return `Set ${many} to ${{ live: 'Live', hidden: 'Hidden', closed: 'Closed' }[value]} (admin table)`;
  if (field === 'categories') {
    return `${{ add: `Add category ${value} to`, remove: `Remove category ${value} from`, replace: `Set category ${value} on` }[op]} ${many} (admin table)`;
  }
  const shown = typeof value === 'boolean' ? (value ? 'yes' : 'no') : value || 'empty';
  return `Set "${BULK_FIELDS[field].label}" to ${shown} on ${many} (admin table)`;
}

export function b64(s) {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export async function gql(token, query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'site-admin-table' },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`GitHub ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

/**
 * Make one `change` (already checked with changeError) to the listings named by `slugs` (file names
 * without .json) on `branch`. Returns lists of slugs: changed, unchanged, skipped (only category) and
 * missing (file gone), plus `data` (each listing found, as it is now, by slug) and the commit.
 */
export async function changeListings({ token, repo, branch = 'main', slugs, change }) {
  const [owner, name] = repo.split('/');
  for (let attempt = 0; attempt < 2; attempt++) {
    const head = await gql(token, 'query($o:String!,$n:String!,$r:String!){repository(owner:$o,name:$n){ref(qualifiedName:$r){target{oid}}}}',
      { o: owner, n: name, r: `refs/heads/${branch}` });
    const oid = head.data?.repository?.ref?.target?.oid;
    if (!oid) throw new Error(head.errors?.[0]?.message ?? 'Could not read the branch');

    const fields = slugs.map((s, i) => `f${i}: object(expression: ${JSON.stringify(`${oid}:${DIR}${s}.json`)}) { ... on Blob { text } }`);
    const files = await gql(token, `query($o:String!,$n:String!){repository(owner:$o,name:$n){${fields.join('\n')}}}`, { o: owner, n: name });
    const repoData = files.data?.repository;
    if (!repoData) throw new Error(files.errors?.[0]?.message ?? 'Could not read the listings');

    const changed = [], unchanged = [], skipped = [], missing = [], additions = [], data = {};
    slugs.forEach((s, i) => {
      const text = repoData[`f${i}`]?.text;
      if (text == null) return missing.push(s);
      const next = applyChange(text, change);
      data[s] = JSON.parse(next.text ?? text);
      if (next.skipped) return skipped.push(s);
      if (!next.text) return unchanged.push(s);
      changed.push(s);
      additions.push({ path: `${DIR}${s}.json`, contents: b64(next.text) });
    });
    if (!additions.length) return { changed, unchanged, skipped, missing, data, commit: null };

    const body = changed.map((s) => `- ${s}`).join('\n');
    const out = await gql(token,
      'mutation($input:CreateCommitOnBranchInput!){createCommitOnBranch(input:$input){commit{oid url}}}',
      { input: {
        branch: { repositoryNameWithOwner: repo, branchName: branch },
        expectedHeadOid: oid,
        message: { headline: headline(change, changed.length), body },
        fileChanges: { additions },
      } });
    const commit = out.data?.createCommitOnBranch?.commit;
    if (commit) return { changed, unchanged, skipped, missing, data, commit };
    const msg = out.errors?.[0]?.message ?? 'Could not save';
    // Someone else (an editor or a nightly job) saved in between: read again and retry once.
    if (attempt === 0 && /expected|head|oid/i.test(msg)) continue;
    throw new Error(msg);
  }
  throw new Error('The site changed while saving. Please try again.');
}
