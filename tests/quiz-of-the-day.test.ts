import test from 'node:test';
import assert from 'node:assert/strict';
import {
  amsterdamDayKey,
  dayNumber,
  nextAmsterdamMidnight,
  pickQuizOfTheDayId,
  quizOfTheDayIndex,
  secondsUntilNextAmsterdamMidnight,
  shuffledPool,
} from '@/lib/quiz-of-the-day';

test('the day is the Amsterdam calendar date, not the UTC one', () => {
  // 23:30 UTC in winter is already the next day in Amsterdam (UTC+1).
  assert.equal(amsterdamDayKey(new Date('2026-01-10T23:30:00Z')), '2026-01-11');
  // 22:30 UTC in summer is 00:30 the next day (UTC+2).
  assert.equal(amsterdamDayKey(new Date('2026-07-10T22:30:00Z')), '2026-07-11');
  assert.equal(amsterdamDayKey(new Date('2026-07-10T21:30:00Z')), '2026-07-10');
  assert.equal(dayNumber(new Date('1970-01-01T12:00:00Z')), 0);
  assert.equal(dayNumber(new Date('2026-10-26T12:00:00Z')), 20752);
  assert.equal(dayNumber(new Date('2026-10-26T23:30:00Z')), 20753);
});

test('seconds until midnight follow Amsterdam time, also across a clock change', () => {
  assert.equal(secondsUntilNextAmsterdamMidnight(new Date('2026-01-10T22:00:00Z')), 3600);
  assert.equal(secondsUntilNextAmsterdamMidnight(new Date('2026-07-10T20:00:00Z')), 2 * 3600);
  // Summer time starts 2026-03-29: that day has 23 hours. 12:00 UTC = 14:00 local.
  assert.equal(secondsUntilNextAmsterdamMidnight(new Date('2026-03-29T12:00:00Z')), 10 * 3600);
  // Summer time ends 2026-10-25: 25 hours. 12:00 UTC = 13:00 local.
  assert.equal(secondsUntilNextAmsterdamMidnight(new Date('2026-10-25T12:00:00Z')), 11 * 3600);
  assert.equal(nextAmsterdamMidnight(new Date('2026-01-10T12:00:00Z')).toISOString(), '2026-01-10T23:00:00.000Z');
});

test('the position is stable within an Amsterdam day and moves on at its midnight', () => {
  const morning = quizOfTheDayIndex(30, new Date('2026-10-26T05:00:00Z'));
  const night = quizOfTheDayIndex(30, new Date('2026-10-26T22:59:00Z'));
  const tomorrow = quizOfTheDayIndex(30, new Date('2026-10-26T23:01:00Z'));
  assert.equal(morning, night);
  assert.equal(tomorrow, (morning + 1) % 30);
});

test('an empty or invalid pool falls back to index 0', () => {
  assert.equal(quizOfTheDayIndex(0), 0);
  assert.equal(quizOfTheDayIndex(-3), 0);
  assert.equal(pickQuizOfTheDayId([]), null);
});

test('every quiz comes up exactly once per cycle, in a different order each cycle', () => {
  const ids = Array.from({ length: 40 }, (_, i) => `quiz-${String(i).padStart(3, '0')}`);
  const start = new Date('2026-11-01T12:00:00Z');
  // Align to a cycle start so the 40 days below are one whole cycle.
  const offset = (40 - (dayNumber(start) % 40)) % 40;
  const cycleStart = new Date(start.getTime() + offset * 86_400_000);
  const day = (n: number) => new Date(cycleStart.getTime() + n * 86_400_000);

  const first = Array.from({ length: 40 }, (_, n) => pickQuizOfTheDayId(ids, day(n)));
  const second = Array.from({ length: 40 }, (_, n) => pickQuizOfTheDayId(ids, day(40 + n)));
  assert.equal(new Set(first).size, 40);
  assert.equal(new Set(second).size, 40);
  assert.notDeepEqual(first, second);
});

test('the pick does not depend on the order the pool arrives in, and is not sequential', () => {
  const ids = Array.from({ length: 60 }, (_, i) => `id-${i}`);
  const now = new Date('2026-12-03T10:00:00Z');
  assert.equal(pickQuizOfTheDayId(ids, now), pickQuizOfTheDayId([...ids].reverse(), now));

  const order = shuffledPool(ids, 7);
  const adjacent = order.filter((id, i) => i > 0 && Number(id.slice(3)) === Number(order[i - 1].slice(3)) + 1);
  assert.ok(adjacent.length < 6, `expected a shuffle, got ${adjacent.length} consecutive neighbours`);
});
