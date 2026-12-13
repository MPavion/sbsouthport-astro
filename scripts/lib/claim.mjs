// Pure helpers for claiming a listing (no network), shared by the build script, the API and tests.

/** Free email providers: an address there proves nothing about owning a business website. */
export const FREE_MAIL = /^(gmail|googlemail|hotmail|outlook|live|msn|yahoo|ymail|icloud|me|mac|aol|btinternet|btopenworld|sky|virginmedia|talktalk|tiscali|ntlworld|blueyonder|protonmail|proton|gmx|mail|zoho)\.[a-z.]+$/i;

/** "info@acme.co.uk" -> "i•••@acme.co.uk", so the page never shows the full address. */
export function maskEmail(email) {
  const [box, domain] = String(email).split('@');
  if (!box || !domain) return '';
  return `${box[0]}${'•'.repeat(Math.min(Math.max(box.length - 1, 3), 6))}@${domain}`;
}

/** The website's own domain ("www.acme.co.uk/x" -> "acme.co.uk"), or null for no site or a site that isn't theirs. */
export function claimDomain(website, notOwnSite = () => false) {
  if (!website || notOwnSite(website)) return null;
  try {
    const h = new URL(website).hostname.toLowerCase().replace(/^www\./, '');
    return h.includes('.') && !FREE_MAIL.test(h) ? h : null;
  } catch { return null; }
}

/** True when the email is at the domain or one of its subdomains. */
export function emailAtDomain(email, domain) {
  if (!email || !domain) return false;
  const at = String(email).toLowerCase().trim().split('@')[1] ?? '';
  return at === domain || at.endsWith('.' + domain);
}

export const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[a-z]{2,24}$/i.test(String(s ?? '').trim());

/** Does the claimant's name match a Companies House officer? A hint for a manual check, never proof. */
export function officerMatch(name, officers) {
  const words = (s) => String(s).toLowerCase().replace(/[^a-z\s'-]/g, ' ').split(/\s+/).filter((w) => w.length > 1);
  const mine = words(name);
  if (mine.length < 2) return null;
  for (const o of String(officers ?? '').split(/,\s*/).filter(Boolean)) {
    const theirs = words(o);
    // first and last name must both appear
    if (theirs.includes(mine[0]) && theirs.includes(mine[mine.length - 1])) return o;
  }
  return null;
}

/** Six-digit code. */
export function newCode(rand = crypto.getRandomValues(new Uint32Array(1))[0]) {
  return String(rand % 1_000_000).padStart(6, '0');
}
