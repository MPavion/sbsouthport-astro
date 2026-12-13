// Helpers for the category page map and filters. Plain JS so the node tests can import it.

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** "09:30 AM" -> minutes after midnight, or null. */
function toMinutes(t) {
  const m = /^(\d{1,2})(?::(\d{2}))?\s*([AP]M)$/i.exec(t.trim());
  if (!m) return null;
  let h = Number(m[1]) % 12;
  if (m[3].toUpperCase() === 'PM') h += 12;
  return h * 60 + Number(m[2] ?? 0);
}

/**
 * One day's hours as "open-close" in minutes ("570-1230"), "0-1440" for 24 hours,
 * or "" when closed or unknown. close <= open means it runs past midnight.
 */
export function compactDay(value) {
  if (!value) return '';
  const v = String(value).trim();
  if (/24 hours/i.test(v)) return '0-1440';
  const parts = v.split(/\s*[-–]\s*/);
  if (parts.length !== 2) return '';
  const a = toMinutes(parts[0]);
  const b = toMinutes(parts[1]);
  return a == null || b == null ? '' : `${a}-${b}`;
}

/**
 * Days whose hours can't be trusted. The 2024 import wrote "24 hours open" for days a
 * business was really closed (or the hours were missing), so a "24 hours" day next to
 * days with normal opening times is almost always wrong. A place open 24 hours every
 * listed day (a hospital, a cash machine) is left alone.
 */
export function unsureDays(hours) {
  if (!hours) return [];
  const allDay = DAYS.filter((d) => /24 hours/i.test(String(hours[d] ?? '')));
  const timed = DAYS.filter((d) => { const c = compactDay(hours[d]); return c && c !== '0-1440'; });
  return allDay.length && timed.length ? allDay : [];
}

/** Seven compact days, Monday first, joined with "|". Empty string when no hours at all. Unsure days count as unknown. */
export function compactHours(hours) {
  if (!hours) return '';
  const unsure = new Set(unsureDays(hours));
  const days = DAYS.map((d) => (unsure.has(d) ? '' : compactDay(hours[d])));
  return days.some(Boolean) ? days.join('|') : '';
}

/**
 * Is it open at this moment? day: 0 = Monday. minutes: after midnight.
 * Also checks the previous day's late-night hours.
 */
export function isOpenAt(compact, day, minutes) {
  if (!compact) return false;
  const days = compact.split('|');
  const range = (s) => (s ? s.split('-').map(Number) : null);
  const today = range(days[day]);
  if (today) {
    const [a, b] = today;
    if (b > a ? minutes >= a && minutes < b : minutes >= a) return true;
  }
  const prev = range(days[(day + 6) % 7]);
  if (prev) {
    const [a, b] = prev;
    if (b <= a && b !== 1440 && minutes < b) return true;
  }
  return false;
}

/** Distance in km between two points. */
function km(lat1, lng1, lat2, lng2) {
  const r = Math.PI / 180;
  const x = (lng2 - lng1) * r * Math.cos(((lat1 + lat2) / 2) * r);
  const y = (lat2 - lat1) * r;
  return Math.sqrt(x * x + y * y) * 6371;
}

/**
 * Which area a listing is in. Uses the area name if the address contains it,
 * otherwise the nearest area centre within maxKm. Areas come from site.config.json.
 * Falls back to the postcode district when the town has no areas set up.
 */
export function areaFor(listing, areas, maxKm = 3) {
  const address = String(listing.address ?? '');
  if (!areas?.length) {
    const district = String(listing.postcode ?? '').trim().split(/\s+/)[0].toUpperCase();
    return district || '';
  }
  for (const a of areas) {
    if (new RegExp(`(^|,)\\s*${a.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*(,|$)`, 'i').test(address)) return a.name;
  }
  const lat = Number(listing.lat);
  const lng = Number(listing.lng);
  if (!lat || !lng) return '';
  let best = '';
  let bestKm = maxKm;
  for (const a of areas) {
    const d = km(lat, lng, a.lat, a.lng);
    if (d < bestKm) {
      bestKm = d;
      best = a.name;
    }
  }
  return best;
}
