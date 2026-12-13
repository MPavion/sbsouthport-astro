// Dates for What's On events, shared by the site, the Keystatic admin and the tests.
// Dates are plain 'YYYY-MM-DD' strings in UK local time; times are 'HH:MM' (24 hour).

export const TIME_ZONE = 'Europe/London';

export const EVENT_CATEGORIES = [
  { value: 'social', label: 'Social and clubs' },
  { value: 'sport', label: 'Sport and fitness' },
  { value: 'arts', label: 'Arts, crafts and music' },
  { value: 'learning', label: 'Talks and learning' },
  { value: 'support', label: 'Support and wellbeing' },
  { value: 'faith', label: 'Faith' },
  { value: 'volunteering', label: 'Volunteering and community' },
  { value: 'outdoors', label: 'Outdoors and nature' },
  { value: 'markets', label: 'Markets, fairs and festivals' },
  { value: 'other', label: 'Other' },
];

// Who an event or group is for. More than one can be picked.
export const AUDIENCES = [
  { value: 'everyone', label: 'Everyone' },
  { value: 'children', label: 'Children' },
  { value: 'teens', label: 'Teenagers' },
  { value: 'families', label: 'Families' },
  { value: 'adults', label: 'Adults' },
  { value: 'men', label: 'Men' },
  { value: 'women', label: 'Women' },
  { value: 'older', label: 'Older people (50+)' },
  { value: 'disabled', label: 'Disabled people and carers' },
];

export function audienceLabels(values) {
  return (values ?? []).map((v) => AUDIENCES.find((a) => a.value === v)?.label).filter(Boolean);
}

export const REPEAT_OPTIONS = [
  { value: 'none', label: 'One-off (does not repeat)' },
  { value: 'weekly', label: 'Every week' },
  { value: 'fortnightly', label: 'Every other week' },
  { value: 'monthly-weekday', label: 'Monthly, same weekday (e.g. 2nd Tuesday)' },
  { value: 'monthly-last', label: 'Monthly, last weekday (e.g. last Friday)' },
  { value: 'monthly-date', label: 'Monthly, same date (e.g. the 15th)' },
];

const DAY = 86400000;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ORD = ['1st', '2nd', '3rd', '4th', '5th'];

export const toMs = (d) => Date.parse(d + 'T00:00:00Z');
export const fromMs = (ms) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (d, n) => fromMs(toMs(d) + n * DAY);
const isDate = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(toMs(d));

/** Today's date in the UK, as YYYY-MM-DD. */
export function todayLocal(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

function daysInMonth(y, m) { return new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); }

/**
 * Every date the event happens on between from and to (inclusive), oldest first.
 * ev: { date, repeat, repeatUntil, skipDates }
 */
export function occurrences(ev, from, to) {
  const start = ev?.date;
  if (!isDate(start) || !isDate(from) || !isDate(to)) return [];
  const repeat = ev.repeat || 'none';
  const skip = new Set((ev.skipDates ?? []).filter(Boolean));
  let end = to;
  if (repeat !== 'none' && isDate(ev.repeatUntil) && ev.repeatUntil < end) end = ev.repeatUntil;
  const out = [];
  const push = (d) => { if (d >= from && d <= end && d >= start && !skip.has(d)) out.push(d); };

  if (repeat === 'none') {
    // An event over several days (endDate) is listed once, on its first day inside the window.
    const last = isDate(ev.endDate) && ev.endDate > start ? ev.endDate : start;
    if (last >= from && start <= to) {
      const first = start >= from ? start : from;
      if (!skip.has(first) || last > start) out.push(first);
    }
    return out;
  }

  if (repeat === 'weekly' || repeat === 'fortnightly') {
    const step = repeat === 'weekly' ? 7 : 14;
    let d = start;
    if (from > start) {
      const gap = Math.round((toMs(from) - toMs(start)) / DAY);
      d = addDays(start, Math.ceil(gap / step) * step);
    }
    for (; d <= end; d = addDays(d, step)) push(d);
    return out;
  }

  const s = new Date(toMs(start));
  const weekday = s.getUTCDay();
  const dom = s.getUTCDate();
  const nth = Math.ceil(dom / 7);
  const f = new Date(toMs(from > start ? from : start));
  let y = f.getUTCFullYear(), m = f.getUTCMonth();
  for (let i = 0; i < 1200; i++, m++) {
    if (m > 11) { m = 0; y++; }
    const first = fromMs(Date.UTC(y, m, 1));
    if (first > end) break;
    const dim = daysInMonth(y, m);
    let day = null;
    if (repeat === 'monthly-date') day = dom <= dim ? dom : null;
    else {
      const firstWd = new Date(Date.UTC(y, m, 1)).getUTCDay();
      const firstMatch = 1 + ((weekday - firstWd + 7) % 7);
      if (repeat === 'monthly-last') day = firstMatch + 7 * Math.floor((dim - firstMatch) / 7);
      else { const c = firstMatch + 7 * (nth - 1); day = c <= dim ? c : null; }
    }
    if (day) push(fromMs(Date.UTC(y, m, day)));
  }
  return out;
}

/** Plain-English repeat pattern, e.g. "Every Tuesday" or "2nd Tuesday of the month". */
/** "19 to 22 August 2027" for a one-off event over several days, else ''. */
export function spanLabel(ev) {
  if ((ev?.repeat || 'none') !== 'none' || !isDate(ev?.date) || !isDate(ev?.endDate) || ev.endDate <= ev.date) return '';
  const fmt = (d, opts) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...opts }).format(new Date(toMs(d)));
  const [a, b] = [ev.date, ev.endDate];
  if (a.slice(0, 7) === b.slice(0, 7)) return `${fmt(a, { day: 'numeric' })} to ${fmt(b, { day: 'numeric', month: 'long', year: 'numeric' })}`;
  if (a.slice(0, 4) === b.slice(0, 4)) return `${fmt(a, { day: 'numeric', month: 'long' })} to ${fmt(b, { day: 'numeric', month: 'long', year: 'numeric' })}`;
  return `${fmt(a, { day: 'numeric', month: 'long', year: 'numeric' })} to ${fmt(b, { day: 'numeric', month: 'long', year: 'numeric' })}`;
}

export function repeatLabel(ev) {
  if (!isDate(ev?.date)) return '';
  const s = new Date(toMs(ev.date));
  const wd = WEEKDAYS[s.getUTCDay()];
  const dom = s.getUTCDate();
  switch (ev.repeat) {
    case 'weekly': return `Every ${wd}`;
    case 'fortnightly': return `Every other ${wd}`;
    case 'monthly-weekday': return `${ORD[Math.ceil(dom / 7) - 1]} ${wd} of the month`;
    case 'monthly-last': return `Last ${wd} of the month`;
    case 'monthly-date': return `The ${ordinal(dom)} of every month`;
    default: return '';
  }
}

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** iCalendar RRULE for the repeat pattern, or '' for one-off events. */
export function rrule(ev) {
  if (!isDate(ev?.date)) return '';
  const s = new Date(toMs(ev.date));
  const by = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][s.getUTCDay()];
  const until = isDate(ev.repeatUntil) ? `;UNTIL=${ev.repeatUntil.replaceAll('-', '')}T235959Z` : '';
  switch (ev.repeat) {
    case 'weekly': return `FREQ=WEEKLY${until}`;
    case 'fortnightly': return `FREQ=WEEKLY;INTERVAL=2${until}`;
    case 'monthly-weekday': return `FREQ=MONTHLY;BYDAY=${Math.ceil(s.getUTCDate() / 7)}${by}${until}`;
    case 'monthly-last': return `FREQ=MONTHLY;BYDAY=-1${by}${until}`;
    case 'monthly-date': return `FREQ=MONTHLY;BYMONTHDAY=${s.getUTCDate()}${until}`;
    default: return isDate(ev.endDate) && ev.endDate > ev.date && (ev.repeat || 'none') === 'none' ? `FREQ=DAILY;UNTIL=${ev.endDate.replaceAll('-', '')}T235959Z` : '';
  }
}

export function categoryLabel(value) {
  return EVENT_CATEGORIES.find((c) => c.value === value)?.label ?? 'Other';
}

/** "Tue 15 Dec" style label. */
export function shortDate(d) {
  return new Date(toMs(d)).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}
export function longDate(d) {
  return new Date(toMs(d)).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** "7:30pm" from "19:30". */
export function niceTime(t) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t ?? '');
  if (!m) return '';
  const h = Number(m[1]);
  return `${h % 12 || 12}${m[2] === '00' ? '' : ':' + m[2]}${h < 12 ? 'am' : 'pm'}`;
}
export function timeRange(start, end) {
  const a = niceTime(start), b = niceTime(end);
  return a && b ? `${a} to ${b}` : a;
}

export function slugify(s) {
  return String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'entry';
}
