/**
 * Which quiz is the quiz of the day.
 *
 * One free quiz a day, the same for everybody on every platform. The day
 * changes at midnight in Amsterdam (the audience lives there), not at UTC
 * midnight. Within a pool the quizzes are walked in a seeded shuffle: each
 * quiz comes up exactly once per cycle of `pool size` days, and the order is
 * a different pseudo-random permutation every cycle, so consecutive days are
 * not consecutive chapters of the same book.
 *
 * Everything here is pure (a Date in, a value out) so it can be unit tested;
 * the database half is in `quiz-of-the-day-pick.ts`.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const TIME_ZONE = 'Europe/Amsterdam';

const DATE_FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const CLOCK_FORMAT = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

interface Wall {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function amsterdamWall(at: Date): Wall {
  const parts: Record<string, number> = {};
  for (const part of CLOCK_FORMAT.formatToParts(at)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
  };
}

/** The Amsterdam calendar date of `now` as "YYYY-MM-DD". */
export function amsterdamDayKey(now: Date = new Date()): string {
  return DATE_FORMAT.format(now);
}

/** Whole days since the Unix epoch of the Amsterdam calendar date of `now`. */
export function dayNumber(now: Date = new Date()): number {
  const [year, month, day] = amsterdamDayKey(now).split('-').map(Number);
  return Math.round(Date.UTC(year, month - 1, day) / MS_PER_DAY);
}

/** The instant at which the Amsterdam day after the one containing `now` begins. */
export function nextAmsterdamMidnight(now: Date = new Date()): Date {
  const wall = amsterdamWall(now);
  // Midnight of the next calendar date, read as if it were UTC, then moved by
  // the zone offset at that moment. Two passes settle the offset across a
  // summer-time change.
  const nextWallAsUtc = Date.UTC(wall.year, wall.month - 1, wall.day + 1);
  let guess = nextWallAsUtc;
  for (let pass = 0; pass < 2; pass++) {
    const at = amsterdamWall(new Date(guess));
    const shown = Date.UTC(at.year, at.month - 1, at.day, at.hour, at.minute, at.second);
    guess += nextWallAsUtc - shown;
  }
  return new Date(guess);
}

/** Seconds until the quiz of the day changes (always at least 1). */
export function secondsUntilNextAmsterdamMidnight(now: Date = new Date()): number {
  return Math.max(1, Math.ceil((nextAmsterdamMidnight(now).getTime() - now.getTime()) / 1000));
}

/** Position of today's quiz within the current cycle of a pool of `poolSize` quizzes. */
export function quizOfTheDayIndex(poolSize: number, now: Date = new Date()): number {
  if (!Number.isInteger(poolSize) || poolSize < 1) return 0;
  return dayNumber(now) % poolSize;
}

/** Which pass over the pool this is; the pool is reshuffled every cycle. */
export function quizOfTheDayCycle(poolSize: number, now: Date = new Date()): number {
  if (!Number.isInteger(poolSize) || poolSize < 1) return 0;
  return Math.floor(dayNumber(now) / poolSize);
}

/** 32-bit string hash (FNV-1a with a murmur3 finaliser so near-equal ids spread out). */
export function hashString(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;
  return hash >>> 0;
}

/** The pool in this cycle's order: a stable permutation, the same input giving the same output. */
export function shuffledPool(ids: readonly string[], cycle: number): string[] {
  return ids
    .map((id) => ({ id, key: hashString(`${cycle}:${id}`) }))
    .sort((a, b) => a.key - b.key || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((entry) => entry.id);
}

/**
 * Today's quiz id from the pool of candidate ids. The pool is sorted first so
 * the caller's order does not matter. Null for an empty pool.
 */
export function pickQuizOfTheDayId(ids: readonly string[], now: Date = new Date()): string | null {
  if (ids.length === 0) return null;
  const pool = [...new Set(ids)].sort();
  const order = shuffledPool(pool, quizOfTheDayCycle(pool.length, now));
  return order[quizOfTheDayIndex(pool.length, now)] ?? null;
}
