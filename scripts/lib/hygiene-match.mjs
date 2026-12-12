// Matching directory listings to Food Standards Agency food hygiene ratings (FHRS).
// Pure functions only, so they can be unit-tested without the network.

/** "pr8 1aa" / "PR81AA" -> "PR8 1AA". Returns '' for anything that is not a full UK postcode. */
export function normalisePostcode(pc) {
  const s = String(pc ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const m = s.match(/^([A-Z]{1,2}\d[A-Z\d]?)(\d[A-Z]{2})$/);
  return m ? `${m[1]} ${m[2]}` : '';
}

// Words that say nothing about which business it is.
const FILLER = new Set([
  'the', 'and', 'of', 'at', 'in', 'on', 'a', 'an', 'by',
  'ltd', 'limited', 'plc', 'llp', 'co', 'company', 'cic', 'uk', 't/a', 'ta',
  'southport', 'birkdale', 'ainsdale', 'churchtown', 'formby', 'crossens', 'hillside', 'merseyside',
]);

/** Lower-case words of a business name with punctuation and filler words removed. */
export function nameTokens(name, extraFiller = []) {
  const extra = new Set(extraFiller.map((w) => String(w).toLowerCase()));
  return String(name ?? '')
    .toLowerCase()
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((w) => w && !FILLER.has(w) && !extra.has(w));
}

/**
 * How alike two business names are, 0 to 1.
 * 1 when the words of the shorter name all appear in the longer one ("Sir Henry Segrave" vs
 * "The Sir Henry Segrave JD Wetherspoon"), otherwise the share of words they have in common.
 */
export function nameScore(a, b, extraFiller = []) {
  const ta = nameTokens(a, extraFiller);
  const tb = nameTokens(b, extraFiller);
  if (!ta.length || !tb.length) return 0;
  const joinedA = ta.join('');
  const joinedB = tb.join('');
  if (joinedA === joinedB) return 1;
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  const longSet = new Set(long);
  const shared = short.filter((w) => longSet.has(w)).length;
  // Every word of the shorter name is in the longer one. Single short words ("bar", "cafe")
  // are too common to trust on their own.
  if (shared === short.length && (short.length >= 2 || short[0].length >= 5)) return 0.95;
  // "Mc Donalds" vs "McDonalds": compare with the spaces taken out.
  if (joinedA.length >= 6 && joinedB.length >= 6 && (joinedA.includes(joinedB) || joinedB.includes(joinedA))) return 0.9;
  const union = new Set([...ta, ...tb]).size;
  return shared / union;
}

/** Distance in metres between two lat/lng points. */
export function metresBetween(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const MATCH_SCORE = 0.8; // same postcode
export const NEARBY_SCORE = 0.95; // no postcode match, but within NEARBY_METRES
export const NEARBY_METRES = 75;

/**
 * Finds the FHRS establishment for one listing, or null.
 * listing: { name, postcode, lat, lng }
 * index:   result of indexEstablishments()
 * Returns { establishment, score, how } where how is 'postcode' or 'nearby'.
 * A match must be clearly better than the runner-up, so two branches of a chain on one
 * postcode, or two similar names, are left for a person to decide.
 */
export function matchListing(listing, index, extraFiller = []) {
  const pc = normalisePostcode(listing.postcode) || normalisePostcode(String(listing.address ?? '').match(/[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}/i)?.[0]);
  const pick = (cands, min, how) => {
    const scored = cands
      .map((e) => ({ establishment: e, score: nameScore(listing.name, e.BusinessName, extraFiller) }))
      .filter((s) => s.score >= min)
      .sort((a, b) => b.score - a.score);
    if (!scored.length) return null;
    const exactWinner = scored[0].score === 1 && (scored[1]?.score ?? 0) < 1;
    if (scored.length > 1 && !exactWinner && scored[1].score >= scored[0].score - 0.05) {
      // Same name on the same site (for example a pub and its kitchen registered twice):
      // only accept when they are the same business name, and take the latest inspection.
      const top = scored.filter((s) => s.score >= scored[0].score - 0.05);
      const names = new Set(top.map((s) => nameTokens(s.establishment.BusinessName, extraFiller).join(' ')));
      if (names.size > 1) return { ambiguous: top.map((s) => s.establishment) };
      top.sort((a, b) => String(b.establishment.RatingDate ?? '').localeCompare(String(a.establishment.RatingDate ?? '')));
      return { ...top[0], how };
    }
    return { ...scored[0], how };
  };
  if (pc && index.byPostcode.has(pc)) {
    const r = pick(index.byPostcode.get(pc), MATCH_SCORE, 'postcode');
    if (r) return r;
  }
  const lat = Number(listing.lat);
  const lng = Number(listing.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && lat && lng) {
    const near = index.all.filter((e) => {
      const elat = Number(e.geocode?.latitude);
      const elng = Number(e.geocode?.longitude);
      return Number.isFinite(elat) && elat && metresBetween(lat, lng, elat, elng) <= NEARBY_METRES;
    });
    const r = pick(near, NEARBY_SCORE, 'nearby');
    if (r) return r;
  }
  return null;
}

export function indexEstablishments(establishments) {
  const byPostcode = new Map();
  for (const e of establishments) {
    const pc = normalisePostcode(e.PostCode);
    if (!pc) continue;
    if (!byPostcode.has(pc)) byPostcode.set(pc, []);
    byPostcode.get(pc).push(e);
  }
  return { byPostcode, all: establishments };
}

/** The fields the site stores and shows for one establishment. */
export function ratingRecord(e) {
  return {
    fhrsId: e.FHRSID,
    name: e.BusinessName,
    rating: String(e.RatingValue ?? ''),
    ratingDate: e.RatingDate ? String(e.RatingDate).slice(0, 10) : null,
    businessType: e.BusinessType ?? '',
    newRatingPending: !!e.NewRatingPending,
    scheme: e.SchemeType ?? 'FHRS',
  };
}

/** Plain words for a rating value, as the FSA describes them. */
export function ratingLabel(value) {
  return {
    '5': 'Very good', '4': 'Good', '3': 'Generally satisfactory', '2': 'Improvement necessary',
    '1': 'Major improvement necessary', '0': 'Urgent improvement necessary',
    AwaitingInspection: 'Awaiting inspection', AwaitingPublication: 'Awaiting publication', Exempt: 'Exempt',
  }[String(value)] ?? String(value);
}
