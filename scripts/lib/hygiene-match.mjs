// Matching directory listings to Food Standards Agency food hygiene ratings (FHRS).
// Pure functions only, so they can be unit-tested without the network.

/** "PR8 1AA" -> "PR8", and "PR8 " (address withheld by the council) -> "PR8". */
export function postcodeDistrict(pc) {
  const full = normalisePostcode(pc);
  if (full) return full.split(' ')[0];
  const m = String(pc ?? '').toUpperCase().trim().match(/^([A-Z]{1,2}\d[A-Z\d]?)$/);
  return m ? m[1] : '';
}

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

// Words too common to identify a business on their own.
const GENERIC = new Set(['bar', 'pub', 'inn', 'cafe', 'deli', 'shop', 'club', 'hotel', 'grill', 'kitchen', 'pizza', 'fish', 'chip',
  'food', 'tea', 'coffee', 'bistro', 'lounge', 'diner', 'kebab', 'burger', 'store', 'mart', 'news', 'bakery', 'house', 'garden', 'golden', 'new', 'old', 'royal', 'star']);

/** Lower-case words of a business name with punctuation and filler words removed. */
export function nameTokens(name, extraFiller = [], stem = true) {
  const extra = new Set(extraFiller.map((w) => String(w).toLowerCase()));
  return String(name ?? '')
    .toLowerCase()
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((w) => w && !FILLER.has(w) && !extra.has(w))
    // "Wetherspoons" / "Wetherspoon", "Tea Rooms" / "Tea Room"
    .map((w) => (stem && w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));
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
  if (nameTokens(a, extraFiller, false).join('') === nameTokens(b, extraFiller, false).join('')) return 1;
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  const longSet = new Set(long);
  const shared = short.filter((w) => longSet.has(w)).length;
  // Every word of the shorter name is in the longer one. Single short words ("bar", "cafe")
  // are too common to trust on their own.
  if (shared === short.length && (short.length >= 2 || short[0].length >= 5)) return 0.95;
  // A short brand name that starts the longer one: "KFC" vs "KFC Ocean Plaza". Enough on the
  // same postcode, not enough for a match by location alone.
  if (short.length === 1 && short[0].length >= 3 && long[0] === short[0] && !GENERIC.has(short[0])) return 0.85;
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

// Listing categories where a food hygiene rating is expected: food and drink, places to stay,
// clubs and venues with a bar or kitchen, care homes, nurseries and schools. Listings in other
// categories (an ATM or pharmacy inside a supermarket, a car park, a hospital department) only
// get a rating when their name is exactly the name on the FSA record.
export const FOOD_CATEGORIES = new Set([
  'restaurants', 'asian-fusion-restaurant', 'cantonese-restaurant', 'hamburger-restaurant', 'modern-british-restaurant',
  'sushi-restaurant', 'vegan-restaurant', 'chinese-takeaway', 'indian-takeaway', 'fish-and-chips-takeaway', 'pizza-delivery',
  'cafes', 'coffee-shops', 'dog-cafe', 'snack-bar', 'kiosk', 'bubble-tea-shop', 'ice-cream-shop', 'dessert-shop',
  'bars', 'hookah-bar', 'night-club', 'live-music-venue', 'dinner-theatre', 'brewery', 'pool-hall',
  'bakery', 'cake-shop', 'cupcake-shop', 'wedding-bakery', 'pie-shop', 'butchers-shop', 'fish-shop', 'cheese-shop', 'deli',
  'dairy-shop', 'chocolate-shop', 'confectionery-shop', 'sweet-shop', 'greengrocer', 'grocery-shop', 'gourmet-grocery-shop',
  'indian-grocery-shop', 'organic-food-shop', 'health-food-shop', 'frozen-food-shop', 'convenience-shop', 'supermarket',
  'discount-supermarket', 'off-license', 'wine-shop', 'general-shop', 'store', 'variety-shop', 'department-shop',
  'caterer', 'mobile-caterer', 'cooking-class', 'soup-kitchen', 'food-manufacturer', 'food-producer', 'food-products-supplier',
  'produce-wholesaler', 'seafood-wholesaler', 'vegetable-wholesaler', 'fruit-and-vegetable-wholesaler',
  'hotel', 'hotels', 'guest-house', 'bed-and-breakfast', 'lodging', 'indoor-lodging', 'holiday-park', 'campground',
  'function-room-facility', 'event-venue', 'wedding-venue', 'conference-centre', 'community-centre', 'leisure-centre',
  'attractions', 'water-park', 'garden-centre', 'social-club', 'club', 'sports-club', 'golf-club', 'tennis-club',
  'bowling-club', 'cricket-ground', 'football-club', 'rugby-club', 'croquet-club', 'masonic-centre',
  'nursing-home', 'retirement-home', 'assisted-living-facility', 'adult-day-care-centre', 'hospice', 'day-care-centre',
  'nursery-school', 'preschool', 'kindergarten', 'playgroup', 'child-minder', 'child-care-agency', 'after-school-program',
  'childrens-play-centre', 'school', 'primary-school', 'elementary-school', 'secondary-school', 'special-education-school',
  'college', 'hospitality-high-school',
]);

export const MATCH_SCORE = 0.8; // same postcode
export const NEARBY_SCORE = 0.95; // no postcode match, but within NEARBY_METRES
export const NEARBY_METRES = 75;
export const NEARBY_EXACT_METRES = 150; // exact same name, postcode differs

/**
 * Finds the FHRS establishment for one listing, or null.
 * listing: { name, postcode, lat, lng }
 * index:   result of indexEstablishments()
 * Returns { establishment, score, how } where how is 'postcode' or 'nearby'.
 * A match must be clearly better than the runner-up, so two branches of a chain on one
 * postcode, or two similar names, are left for a person to decide.
 */
export function matchListing(listing, index, extraFiller = []) {
  const foodish = !listing.categories || listing.categories.some((c) => FOOD_CATEGORIES.has(c));
  const minFor = (score) => (foodish ? score : 1);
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
    const r = pick(index.byPostcode.get(pc), minFor(MATCH_SCORE), 'postcode');
    if (r) return r;
  }
  const lat = Number(listing.lat);
  const lng = Number(listing.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && lat && lng) {
    const within = (metres) => index.all.filter((e) => {
      const elat = Number(e.geocode?.latitude);
      const elng = Number(e.geocode?.longitude);
      return Number.isFinite(elat) && elat && metresBetween(lat, lng, elat, elng) <= metres;
    });
    const r = pick(within(NEARBY_METRES), minFor(NEARBY_SCORE), 'nearby') ?? pick(within(NEARBY_EXACT_METRES), 1, 'nearby');
    if (r) return r;
  }
  // Mobile caterers, childminders and home bakers often have their address withheld (postcode
  // district only). Accept those on an exact name of two or more words in the same district.
  const district = postcodeDistrict(pc);
  if (district && foodish && nameTokens(listing.name, extraFiller).length >= 2) {
    const same = index.withheld.filter((e) => postcodeDistrict(e.PostCode) === district && nameScore(listing.name, e.BusinessName, extraFiller) === 1);
    if (same.length === 1) return { establishment: same[0], score: 1, how: 'name' };
  }
  return null;
}

export function indexEstablishments(establishments) {
  const byPostcode = new Map();
  const withheld = [];
  for (const e of establishments) {
    const pc = normalisePostcode(e.PostCode);
    if (!pc) {
      withheld.push(e);
      continue;
    }
    if (!byPostcode.has(pc)) byPostcode.set(pc, []);
    byPostcode.get(pc).push(e);
  }
  return { byPostcode, withheld, all: establishments };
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
