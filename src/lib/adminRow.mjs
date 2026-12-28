// One short row per listing for the admin business table (/admin/businesses/). Used when the table is
// built (scripts/build_admin_table.mjs) and after a bulk change, so the table shows the new values at once.
import { areaFor } from './listing-filters.mjs';

/** `d` is the listing file's data, `slug` its file name without .json, `areas` from site.config.json. Empty values are left out. */
export function adminRow(slug, d, areas = []) {
  const row = {
    s: slug,
    n: d.name,
    st: d.status ?? 'live',
    c: (d.categories ?? []).filter(Boolean),
    a: areaFor(d, areas),
    cl: d.claimed ? 1 : 0,
    e: d.email ?? '',
    es: d.emailStatus ?? '',
    p: d.phone || d.mobile || '',
    w: d.website ?? '',
    v: d.vatStatus ?? '',
    vn: d.vatNumber ?? '',
    en: d.enrichedAt ?? '',
    t: d.soleTrader ? 'sole-trader' : d.organisationType && d.organisationType !== 'not-found' ? d.organisationType : '',
    co: d.companyNumber ?? '',
    f: d.featured ? 1 : 0,
    pu: d.paidUntil ?? '',
    mo: d.messagesOptOut ? 1 : 0,
    pp: d.publicPlace ? 1 : 0,
    src: d.source ?? '',
    ad: d.basedIn ? `Based in ${d.basedIn}` : d.address ?? '',
  };
  return Object.fromEntries(Object.entries(row).filter(([, v]) => v !== '' && v !== 0 && !(Array.isArray(v) && !v.length)));
}
