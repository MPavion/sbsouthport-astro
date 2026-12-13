// Paid ("Featured") listings: VAT-registered businesses that pay are shown first in their
// categories with a small Featured label. A listing counts as paid until the end of its
// "Paid until" date. Pages are built ahead of time, so expiry shows at the next build
// (the nightly rebuild keeps this current).
export function isPaid(d, now = new Date()) {
  const until = String(d?.paidUntil ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(until)) return false;
  return until >= now.toISOString().slice(0, 10);
}
