// Train delays and planned works for the town's station. Two sources: notes typed in the admin
// (Visitor guide > Train news) and, once its key is set, National Rail's incidents feed.

const strip = (s) => s.replace(/^<!\[CDATA\[|\]\]>$/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#0*39;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
// Tags may carry a namespace prefix ("com:StartTime"), which varies, so it is ignored.
const inner = (xml, tag) => new RegExp(`<(?:\\w+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${tag}>`).exec(xml)?.[1] ?? '';
const all = (xml, tag) => [...xml.matchAll(new RegExp(`<(?:\\w+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${tag}>`, 'g'))].map((m) => m[1]);
const ukDate = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); };

/** National Rail Knowledgebase incidents (XML) that affect the given train companies and mention one of the words. */
export function parseIncidents(xml, { operators = [], words = [] }) {
  return all(xml, 'PtIncident').flatMap((x) => {
    if (/true/i.test(inner(x, 'ClearedIncident'))) return [];
    const ops = all(x, 'OperatorRef').map((s) => s.trim());
    if (operators.length && !ops.some((o) => operators.includes(o))) return [];
    const text = strip(inner(x, 'Summary'));
    const about = `${text} ${strip(inner(x, 'RoutesAffected'))} ${strip(inner(x, 'Description'))}`.toLowerCase();
    if (!text || (words.length && !words.some((w) => about.includes(w.toLowerCase())))) return [];
    const when = inner(x, 'ValidityPeriod');
    const from = ukDate(inner(when, 'StartTime'));
    if (!from) return [];
    const link = strip(inner(inner(x, 'InfoLinks'), 'Uri'));
    return [{ from, to: ukDate(inner(when, 'EndTime')), text, link: /^https:\/\//.test(link) ? link : '' }];
  });
}

/** Notes that apply on a date (an open-ended one only counts for a week from today), at most three. */
export function newsFor(list, date, today) {
  const week = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86400000).toISOString().slice(0, 10);
  return list.filter((n) => n.text && n.from <= date && (n.to ? date <= n.to : date <= week)).slice(0, 3);
}
