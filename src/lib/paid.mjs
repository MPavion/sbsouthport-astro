// Paid ("Featured") listings: VAT-registered businesses that pay are shown first in their
// categories with a small Featured label. A listing counts as paid until the end of its
// "Paid until" date. Pages are built ahead of time, so expiry shows at the next build
// (the nightly rebuild keeps this current).
export function isPaid(d, now = new Date()) {
  const until = String(d?.paidUntil ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(until)) return false;
  return until >= now.toISOString().slice(0, 10);
}

/**
 * Category page order: paid listings, then confirmed small traders (soleTrader ticked), then everyone
 * else, keeping the incoming A to Z within each group. `top` is how many come before the gap;
 * 0 means no gap, because there are no small traders or nobody else to separate them from.
 */
export function categoryOrder(listings, now = new Date()) {
  const paid = [], small = [], rest = [];
  for (const l of listings) (isPaid(l.data, now) ? paid : l.data.soleTrader ? small : rest).push(l);
  const anySmall = small.length > 0 || paid.some((l) => l.data.soleTrader);
  return { sorted: [...paid, ...small, ...rest], top: anySmall && rest.length ? paid.length + small.length : 0 };
}
