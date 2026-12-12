import { getCollection, type CollectionEntry } from 'astro:content';
import { occurrences, todayLocal, addDays } from './recurrence.mjs';

export type Ev = CollectionEntry<'events'>;
export type Group = CollectionEntry<'groups'>;

export async function liveEvents() {
  return (await getCollection('events', (e) => e.data.status === 'live')).sort((a, b) => a.data.title.localeCompare(b.data.title));
}

export async function liveGroups() {
  return (await getCollection('groups', (g) => g.data.status === 'live')).sort((a, b) => a.data.name.localeCompare(b.data.name));
}

export async function groupMap() {
  return new Map((await liveGroups()).map((g) => [g.id, g]));
}

/** Organiser name for an event: its group if it has a live one, otherwise the organiser text. */
export function organiserOf(e: Ev, groups: Map<string, Group>) {
  const g = e.data.group ? groups.get(e.data.group) : undefined;
  return { name: g?.data.name ?? e.data.organiser ?? '', href: g ? `/community-groups/${g.id}/` : '' };
}

/** All dates of live events from today for `days` days, as a flat list sorted by date then time. */
export async function upcoming(days = 90) {
  const from = todayLocal();
  const to = addDays(from, days);
  const list: { date: string; event: Ev }[] = [];
  for (const e of await liveEvents()) for (const d of occurrences(e.data, from, to)) list.push({ date: d, event: e });
  return list.sort((a, b) => a.date.localeCompare(b.date) || String(a.event.data.startTime ?? '99').padStart(5, '0').localeCompare(String(b.event.data.startTime ?? '99').padStart(5, '0')));
}

export function paragraphs(text?: string | null) {
  return String(text ?? '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
}
