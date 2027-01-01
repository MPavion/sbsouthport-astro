// Works out a day's plan for the "Plan my day" box on /day-out/. Plain JS, no page code, so the
// tests can import it. Stops come from the visitor guide (src/data/visitor-guide.json, planner).

/** Straight-line distance in miles. */
export function miles(a, b) {
  const r = (x) => (x * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}

const DAY_START = 10 * 60 + 30;
const LUNCH_FROM = 11 * 60 + 45;
const LUNCH_MINUTES = 60;
const LENGTH = { half: { stops: 2, end: 14 * 60 + 30 }, full: { stops: 4, end: 17 * 60 } };
const round5 = (n) => Math.max(5, Math.ceil(n / 5) * 5);

/** Rough travel time. Streets are longer than a straight line; short hops are walked even with a car. */
export function travel(a, b, by = 'foot') {
  const mi = miles(a, b);
  if (mi < 0.05) return { minutes: 0, by: 'foot' };
  if (by === 'car' && mi > 0.7) return { minutes: round5(5 + (mi * 1.35 * 60) / 20), by: 'car' };
  return { minutes: round5((mi * 1.25 * 60) / 3), by: 'foot' };
}

/** Month (1-12) and weekday (0 = Sunday) of a YYYY-MM-DD date, or null. */
export function dateParts(date) {
  const ms = /^\d{4}-\d{2}-\d{2}$/.test(date ?? '') ? Date.parse(`${date}T00:00:00Z`) : NaN;
  if (Number.isNaN(ms)) return null;
  const d = new Date(ms);
  return { month: d.getUTCMonth() + 1, weekday: d.getUTCDay() };
}

/** Open that month and weekday, as far as the guide knows. */
export function openOn(stop, date) {
  const d = dateParts(date);
  if (!d) return true;
  return (!stop.months?.length || stop.months.map(Number).includes(d.month)) && !(stop.closedDays ?? []).map(Number).includes(d.weekday);
}

/** Stops that suit the visitor's answers. */
export function suitable(stops, want, start, walkMiles = 1.3) {
  return stops.filter((s) => {
    const has = (t) => s.tags.includes(t);
    if (!openOn(s, want.date)) return false;
    if (s.childrenOnly && want.who !== 'family') return false;
    if (want.who === 'family' && !has('family')) return false;
    if (want.who === 'grown-ups' && !has('grown-ups') && !(has('free') && has('outdoors'))) return false;
    if (want.weather === 'wet' && !has('rainy-day')) return false;
    if (want.dogs && !has('dogs')) return false;
    if (want.free && !has('free')) return false;
    return want.by === 'car' || miles(start, s) <= walkMiles;
  });
}

/** Small repeatable random numbers, so "Try another plan" differs but a seed always gives the same plan. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Food places near a point, nearest first, leaving out any known to be closed for lunch that weekday. */
export function foodNear(food, at, date) {
  const d = dateParts(date);
  return food
    .filter((f) => !d || !(f.shut ?? []).includes(d.weekday))
    .map((f) => ({ f, mi: miles(at, f) }))
    .sort((a, b) => a.mi - b.mi)
    .map((x) => x.f);
}

/** Times for a list of stops with a lunch break. Returns rows in order: stops and one lunch. */
export function schedule(stops, lunch, by = 'foot', start = null) {
  const rows = [];
  let t = DAY_START;
  let here = start;
  let eaten = !lunch;
  const go = (place, kind, minutes) => {
    const leg = here ? travel(here, place, by) : null;
    if (leg && rows.length) t += leg.minutes;
    rows.push({ kind, place, at: t, minutes, leg: leg?.minutes ? leg : null });
    t += minutes;
    here = place;
  };
  for (const s of stops) {
    // Eat first if this stop would push lunch too late.
    if (!eaten && rows.length && t >= LUNCH_FROM) { go(lunch, 'lunch', LUNCH_MINUTES); eaten = true; }
    go(s, 'stop', s.minutes);
  }
  if (!eaten && stops.length) go(lunch, 'lunch', LUNCH_MINUTES);
  return rows;
}

/** The stop you would be leaving when it is time for lunch. */
export function lunchAfter(stops, by = 'foot', start = null) {
  const rows = schedule(stops, null, by, start);
  return (rows.find((r) => r.at + r.minutes >= LUNCH_FROM) ?? rows.at(-1))?.place ?? null;
}

export const endOf = (rows) => (rows.length ? rows.at(-1).at + rows.at(-1).minutes : DAY_START);

/** Pick stops that sit close together and fit the day, then put them in a sensible order. */
export function pickStops(options, want, start) {
  const limit = LENGTH[want.length] ?? LENGTH.full;
  const rand = rng(want.seed ?? 1);
  const pool = [...options];
  const chosen = [];
  const spend = (list) => endOf(schedule(list, list[0] && { ...list[0] }, want.by, start));
  while (pool.length && chosen.length < limit.stops) {
    const scored = pool
      .map((s) => ({ s, score: rand() * 1.2 + (chosen.length ? Math.min(...chosen.map((c) => miles(c, s))) : 0) }))
      .sort((a, b) => a.score - b.score);
    const next = scored.find(({ s }) => !chosen.length || spend(inOrder([...chosen, s], start)) <= limit.end)?.s;
    if (!next) break;
    chosen.push(next);
    pool.splice(pool.indexOf(next), 1);
  }
  return inOrder(chosen, start);
}

/** Nearest next, from the start. */
export function inOrder(stops, start) {
  const left = [...stops];
  const out = [];
  let here = start ?? left[0];
  while (left.length) {
    left.sort((a, b) => miles(here, a) - miles(here, b));
    here = left.shift();
    out.push(here);
  }
  return out;
}

/** The best stop not already in the plan to put in place of one, nearest to it first. Cycles past `skip`. */
export function swapFor(options, stops, old, skip = []) {
  const free = options.filter((o) => !stops.some((s) => s.id === o.id));
  const fresh = free.filter((o) => !skip.includes(o.id));
  return (fresh.length ? fresh : free).sort((a, b) => miles(old, a) - miles(old, b))[0] ?? null;
}

/** "10.30am" from minutes after midnight. */
export function clock(t) {
  const h = Math.floor(t / 60) % 24;
  const m = String(t % 60).padStart(2, '0');
  return `${h % 12 || 12}${m === '00' ? '' : `.${m}`}${h < 12 ? 'am' : 'pm'}`;
}

/** "about 45 minutes", "about 1 hour 15 minutes". */
export function lasts(min) {
  const h = Math.floor(min / 60), m = min % 60;
  return `about ${[h && `${h} hour${h > 1 ? 's' : ''}`, m && `${m} minutes`].filter(Boolean).join(' ')}`;
}

/** Google Maps directions through the plan, in order. */
export function routeUrl(rows, by, start) {
  const at = (p) => `${p.lat},${p.lng}`;
  const pts = rows.map((r) => at(r.place));
  const from = by === 'car' || !start ? pts.shift() : at(start);
  const q = new URLSearchParams({ api: '1', origin: from, destination: pts.pop() ?? from, travelmode: by === 'car' ? 'driving' : 'walking' });
  if (pts.length) q.set('waypoints', pts.join('|'));
  return `https://www.google.com/maps/dir/?${q}`;
}
