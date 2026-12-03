/**
 * The database half of the quiz of the day, shared by the app's
 * `/api/mobile/quiz-of-the-day` and the website dashboard so both show the
 * same quiz on the same day. The rule itself (Amsterdam day, seeded shuffle
 * of the pool) is in `quiz-of-the-day.ts`.
 */

import { Quiz } from '@/database';
import { pickQuizOfTheDayId } from '@/lib/quiz-of-the-day';

// Approved (or legacy, status-less) and still active - the same quizzes the
// catalogue offers. Free ones first: nobody is offered a quiz of the day they
// cannot play.
export const QUIZ_OF_THE_DAY_PLAYABLE = {
  $or: [{ status: 'approved' }, { status: { $exists: false } }],
  isActive: { $ne: false },
};
export const QUIZ_OF_THE_DAY_FREE = { ...QUIZ_OF_THE_DAY_PLAYABLE, isPremium: { $ne: true } };

const FIELDS = 'title slug description imageUrl rewardXp categoryId difficulty isPremium questions.bibleReference';

/** One quiz of `filter` for the day of `now`: the pool's ids (a few KB), then one projected read. */
export async function pickQuizOfTheDayFrom(filter: Record<string, unknown>, now: Date = new Date()) {
  const pool = (await Quiz.find(filter).select('_id').lean()) as Array<{ _id: { toString(): string } }>;
  const id = pickQuizOfTheDayId(
    pool.map((doc) => doc._id.toString()),
    now,
  );
  if (!id) return null;

  return (await Quiz.findById(id).select(FIELDS).lean()) ?? null;
}

/** Today's quiz: a free one, or any playable quiz when there is no free one. Expects a connected DB. */
export async function pickQuizOfTheDay(now: Date = new Date()) {
  return (await pickQuizOfTheDayFrom(QUIZ_OF_THE_DAY_FREE, now)) ?? (await pickQuizOfTheDayFrom(QUIZ_OF_THE_DAY_PLAYABLE, now));
}
