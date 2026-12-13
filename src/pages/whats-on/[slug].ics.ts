import type { APIRoute } from 'astro';
import { site, town } from '../../lib/site';
import { liveEvents, groupMap, organiserOf } from '../../lib/whatson';
import { rrule, addDays, TIME_ZONE } from '../../lib/recurrence.mjs';

export async function getStaticPaths() {
  return (await liveEvents()).map((e) => ({ params: { slug: e.id }, props: { event: e } }));
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
// Lines over 75 octets must be folded.
const fold = (line: string) => line.match(/.{1,73}/gu)!.join('\r\n ');
const hhmm = (t?: string | null) => (t && /^\d{1,2}:\d{2}$/.test(t) ? t.padStart(5, '0').replace(':', '') + '00' : '');

export const GET: APIRoute = async ({ props }) => {
  const e = (props as any).event;
  const d = e.data;
  const groups = await groupMap();
  const org = organiserOf(e, groups);
  const date = String(d.date).replaceAll('-', '');
  const start = hhmm(d.startTime);
  const end = hhmm(d.endTime);
  const host = new URL(site.siteUrl).host;
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//${site.siteName}//What's On//EN`, 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${e.id}@${host}`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    start ? `DTSTART;TZID=${TIME_ZONE}:${date}T${start}` : `DTSTART;VALUE=DATE:${date}`,
    start ? (end ? `DTEND;TZID=${TIME_ZONE}:${date}T${end}` : `DURATION:PT1H`) : `DTEND;VALUE=DATE:${addDays(d.endDate && d.endDate > d.date ? d.endDate : d.date, 1).replaceAll('-', '')}`,
    `SUMMARY:${esc(d.title)}`,
    `DESCRIPTION:${esc([d.summary, d.description, org.name && `Run by ${org.name}`, `${site.siteUrl}/whats-on/${e.id}/`].filter(Boolean).join('\n\n'))}`,
    `LOCATION:${esc([d.venue, d.address, d.postcode, town].filter(Boolean).join(', '))}`,
    `URL:${site.siteUrl}/whats-on/${e.id}/`,
  ];
  const r = start || !d.endDate ? rrule(d) : '';
  if (r) lines.push(`RRULE:${r}`);
  for (const s of d.skipDates ?? []) if (s) lines.push(start ? `EXDATE;TZID=${TIME_ZONE}:${s.replaceAll('-', '')}T${start}` : `EXDATE;VALUE=DATE:${s.replaceAll('-', '')}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return new Response(lines.map(fold).join('\r\n') + '\r\n', {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8' },
  });
};
