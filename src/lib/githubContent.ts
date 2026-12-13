// Small helpers for saving files to the site's GitHub repository from server routes
// (self-serve advert signups and the Stripe webhook). Needs GITHUB_CONTENT_TOKEN:
// a fine-grained token with Contents read/write on this one repository.
// A commit message containing [CI Skip] stops Cloudflare rebuilding the site for a change that isn't public yet.
import { site } from './site';

const api = () => `https://api.github.com/repos/${site.githubRepo}/contents/`;
const headers = (token: string) => ({
  Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json',
  'User-Agent': 'sb-directory-forms', 'X-GitHub-Api-Version': '2022-11-28',
});

export function contentEnv(env: Record<string, any>) {
  const token: string | undefined = env.GITHUB_CONTENT_TOKEN ?? import.meta.env.GITHUB_CONTENT_TOKEN;
  const branch: string = env.GITHUB_CONTENT_BRANCH ?? import.meta.env.GITHUB_CONTENT_BRANCH ?? 'main';
  return token ? { token, branch } : null;
}

export function textToB64(s: string) {
  return bytesToB64(new TextEncoder().encode(s));
}

export function bytesToB64(bytes: Uint8Array) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Create a new file. Returns false if the path is already taken. */
export async function createFile(g: { token: string; branch: string }, path: string, b64: string, message: string) {
  const res = await fetch(api() + path, { method: 'PUT', headers: headers(g.token), body: JSON.stringify({ message, content: b64, branch: g.branch }) });
  if (res.ok) return true;
  if (res.status === 422) return false;
  throw new Error(`GitHub ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

/** Read a JSON file. Returns null if it doesn't exist. */
export async function readJson(g: { token: string; branch: string }, path: string) {
  const res = await fetch(`${api()}${path}?ref=${encodeURIComponent(g.branch)}`, { headers: headers(g.token) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const f = (await res.json()) as { sha: string; content: string };
  const bin = atob(f.content.replace(/\n/g, ''));
  const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  return { sha: f.sha, data };
}

/** Change a JSON file with `change`. Retries once if someone else saved it at the same moment. */
export async function updateJson(g: { token: string; branch: string }, path: string, change: (d: any) => any, message: string) {
  for (let i = 0; i < 2; i++) {
    const cur = await readJson(g, path);
    if (!cur) return false;
    const next = change(structuredClone(cur.data));
    if (JSON.stringify(next) === JSON.stringify(cur.data)) return true;
    const res = await fetch(api() + path, {
      method: 'PUT', headers: headers(g.token),
      body: JSON.stringify({ message, content: textToB64(JSON.stringify(next, null, 2) + '\n'), sha: cur.sha, branch: g.branch }),
    });
    if (res.ok) return true;
    if (res.status !== 409) throw new Error(`GitHub ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
  throw new Error('GitHub kept reporting a conflict');
}
