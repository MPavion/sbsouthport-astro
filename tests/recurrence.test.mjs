import { test } from 'node:test';
import assert from 'node:assert/strict';
import { occurrences, repeatLabel, spanLabel, rrule, niceTime, todayLocal } from '../src/lib/recurrence.mjs';

test('one-off event only inside the window', () => {
  assert.deepEqual(occurrences({ date: '2026-12-20' }, '2026-12-01', '2026-12-31'), ['2026-12-20']);
  assert.deepEqual(occurrences({ date: '2026-12-20' }, '2026-12-21', '2026-12-31'), []);
});

test('weekly starts on the first date on or after the window', () => {
  // 2026-12-01 is a Tuesday
  assert.deepEqual(occurrences({ date: '2026-12-01', repeat: 'weekly' }, '2026-12-10', '2026-12-31'),
    ['2026-12-15', '2026-12-22', '2026-12-29']);
});

test('fortnightly keeps its rhythm and skips cancelled dates', () => {
  assert.deepEqual(occurrences({ date: '2026-12-01', repeat: 'fortnightly', skipDates: ['2026-12-29'] }, '2026-12-02', '2027-01-31'),
    ['2026-12-15', '2027-01-12', '2027-01-26']);
});

test('monthly on the 2nd Tuesday', () => {
  const ev = { date: '2026-12-08', repeat: 'monthly-weekday' };
  assert.deepEqual(occurrences(ev, '2026-12-01', '2027-03-31'), ['2026-12-08', '2027-01-12', '2027-02-09', '2027-03-09']);
  assert.equal(repeatLabel(ev), '2nd Tuesday of the month');
  assert.equal(rrule(ev), 'FREQ=MONTHLY;BYDAY=2TU');
});

test('monthly on the last Friday', () => {
  const ev = { date: '2026-12-25', repeat: 'monthly-last' };
  assert.deepEqual(occurrences(ev, '2026-12-01', '2027-02-28'), ['2026-12-25', '2027-01-29', '2027-02-26']);
  assert.equal(repeatLabel(ev), 'Last Friday of the month');
});

test('monthly on the 31st skips short months', () => {
  assert.deepEqual(occurrences({ date: '2027-01-31', repeat: 'monthly-date' }, '2027-01-01', '2027-04-30'), ['2027-01-31', '2027-03-31']);
});

test('repeat-until ends the series', () => {
  assert.deepEqual(occurrences({ date: '2026-12-01', repeat: 'weekly', repeatUntil: '2026-12-15' }, '2026-12-01', '2027-12-31'),
    ['2026-12-01', '2026-12-08', '2026-12-15']);
});

test('bad data gives no dates instead of crashing', () => {
  assert.deepEqual(occurrences({}, '2026-12-01', '2026-12-31'), []);
  assert.deepEqual(occurrences({ date: 'next week', repeat: 'weekly' }, '2026-12-01', '2026-12-31'), []);
});

test('times and today', () => {
  assert.equal(niceTime('19:30'), '7:30pm');
  assert.equal(niceTime('10:00'), '10am');
  assert.equal(niceTime('12:00'), '12pm');
  assert.equal(todayLocal(new Date('2026-06-30T23:30:00Z')), '2026-07-01'); // BST
});

test('audience labels skip unknown values', async () => {
  const { audienceLabels } = await import('../src/lib/recurrence.mjs');
  assert.deepEqual(audienceLabels(['men', 'older', 'nonsense']), ['Men', 'Older people (50+)']);
  assert.deepEqual(audienceLabels(undefined), []);
});

test('event over several days is listed once, on its first day in the window', () => {
  const ev = { date: '2027-08-19', endDate: '2027-08-22' };
  assert.deepEqual(occurrences(ev, '2027-08-01', '2027-08-31'), ['2027-08-19']);
  assert.deepEqual(occurrences(ev, '2027-08-21', '2027-08-31'), ['2027-08-21']);
  assert.deepEqual(occurrences(ev, '2027-08-23', '2027-08-31'), []);
  assert.equal(spanLabel(ev), '19 to 22 August 2027');
  assert.equal(spanLabel({ date: '2027-09-30', endDate: '2027-10-02' }), '30 September to 2 October 2027');
  assert.equal(rrule(ev), 'FREQ=DAILY;UNTIL=20270822T235959Z');
});
