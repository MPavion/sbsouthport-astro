// Changes the status (live / hidden / closed) of many listings in one commit, for the tick boxes on
// the admin business table (/admin/businesses/). It uses the admin's own GitHub sign-in (the
// Keystatic cookie), so no extra secret is needed, and GitHub's GraphQL API, so a whole batch is
// three requests: read the branch, read the files, write one commit. One commit means one rebuild.

export const STATUSES = ['live', 'hidden', 'closed'];
export const MAX_BATCH = 100;
const DIR = 'src/content/listings/';

/** Set `status` in a listing file's JSON text, keeping Keystatic's layout (2 spaces, newline at end). */
export function withStatus(text, status) {
  const d = JSON.parse(text);
  if (d.status === status) return null;
  d.status = status;
  return JSON.stringify(d, null, 2) + '\n';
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
 * Set `status` on the listings named by `slugs` (file names without .json) on `branch`.
 * Returns { changed: [...slugs], unchanged: [...slugs], missing: [...slugs], commit }.
 */
export async function setListingStatus({ token, repo, branch = 'main', slugs, status }) {
  if (!STATUSES.includes(status)) throw new Error('Unknown status');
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

    const changed = [], unchanged = [], missing = [], additions = [];
    slugs.forEach((s, i) => {
      const text = repoData[`f${i}`]?.text;
      if (text == null) return missing.push(s);
      const next = withStatus(text, status);
      if (next === null) return unchanged.push(s);
      changed.push(s);
      additions.push({ path: `${DIR}${s}.json`, contents: b64(next) });
    });
    if (!additions.length) return { changed, unchanged, missing, commit: null };

    const label = { live: 'Live', hidden: 'Hidden', closed: 'Closed' }[status];
    const headline = `Set ${changed.length} listing${changed.length === 1 ? '' : 's'} to ${label} (admin table)`;
    const body = changed.map((s) => `- ${s}`).join('\n');
    const out = await gql(token,
      'mutation($input:CreateCommitOnBranchInput!){createCommitOnBranch(input:$input){commit{oid url}}}',
      { input: {
        branch: { repositoryNameWithOwner: repo, branchName: branch },
        expectedHeadOid: oid,
        message: { headline, body },
        fileChanges: { additions },
      } });
    const commit = out.data?.createCommitOnBranch?.commit;
    if (commit) return { changed, unchanged, missing, commit };
    const msg = out.errors?.[0]?.message ?? 'Could not save';
    // Someone else (an editor or a nightly job) saved in between: read again and retry once.
    if (attempt === 0 && /expected|head|oid/i.test(msg)) continue;
    throw new Error(msg);
  }
  throw new Error('The site changed while saving. Please try again.');
}
