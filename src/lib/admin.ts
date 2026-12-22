import { site } from './site';

/** The admin's GitHub sign-in from the Keystatic cookie, if that person can edit this site's repository. Otherwise null. */
export async function adminToken(cookies: { get(name: string): { value: string } | undefined }): Promise<string | null> {
  const token = cookies.get('keystatic-gh-access-token')?.value ?? '';
  if (!token) return null;
  try {
    const r = await fetch(`https://api.github.com/repos/${site.githubRepo}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'site-admin-table' },
    });
    return r.ok && ((await r.json()) as any).permissions?.push ? token : null;
  } catch {
    return null;
  }
}
