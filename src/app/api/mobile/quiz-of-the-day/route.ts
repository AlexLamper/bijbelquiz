/**
 * GET /api/mobile/quiz-of-the-day - the one quiz the home screen's daily card
 * needs, and nothing else.
 *
 * The card used to be built from `/api/quizzes`, which returns every quiz with
 * all of its questions, answers and explanations, uncached, just so the phone
 * could pick one. This answers with the card's fields only: the pool's ids
 * and one projected read. The result is memoised per day and
 * marked cacheable, so most opens never reach the database at all.
 */

import { NextResponse } from 'next/server';
import { connectDB, Category } from '@/database';
import { quizThumbnailUrl, resolveQuizImageUrl } from '@/lib/quiz-image';
import { resolveQuizPassage } from '@/lib/quiz-passage';
import { amsterdamDayKey, nextAmsterdamMidnight, secondsUntilNextAmsterdamMidnight } from '@/lib/quiz-of-the-day';
import { pickQuizOfTheDay } from '@/lib/quiz-of-the-day-pick';

export const dynamic = 'force-dynamic';

const CACHE_TTL_MS = 10 * 60 * 1000;

interface CachedPick {
  dayKey: string;
  expiresAt: number;
  body: Record<string, unknown>;
}

let cached: CachedPick | null = null;

function respond(body: Record<string, unknown>, now: Date) {
  // Same pick for everybody until Amsterdam midnight, but never cached past it:
  // no long stale-while-revalidate, so nobody sees yesterday's quiz after the switch.
  const untilMidnight = secondsUntilNextAmsterdamMidnight(now);
  return NextResponse.json(body, {
    status: 200,
    headers: {
      'Cache-Control': `public, max-age=${Math.min(300, untilMidnight)}, s-maxage=${Math.min(600, untilMidnight)}`,
      'Access-Control-Allow-Origin': '*',
    },
  });
}

interface PickedQuiz {
  _id: { toString(): string };
  title: string;
  slug?: string;
  description?: string;
  imageUrl?: string;
  rewardXp?: number;
  difficulty?: string;
  isPremium?: boolean;
  categoryId?: { toString(): string } | null;
  category?: { toString(): string } | null;
  questions?: Array<{ bibleReference?: string }>;
}

interface PickedCategory {
  _id: { toString(): string };
  name?: string;
  title?: string;
  slug?: string;
}

export async function GET() {
  try {
    const now = new Date();
    const dayKey = amsterdamDayKey(now);

    if (cached && cached.dayKey === dayKey && cached.expiresAt > Date.now()) {
      return respond(cached.body, now);
    }

    await connectDB();

    const quiz = (await pickQuizOfTheDay(now)) as PickedQuiz | null;
    if (!quiz) {
      return NextResponse.json({ error: 'No quiz available' }, { status: 404 });
    }

    const categoryRef = quiz.categoryId ?? quiz.category;
    const category = (categoryRef ? await Category.findById(categoryRef).lean() : null) as PickedCategory | null;
    const questions = quiz.questions || [];

    const imageUrl = resolveQuizImageUrl(quiz);
    const body = {
      id: quiz._id.toString(),
      title: quiz.title,
      slug: quiz.slug,
      description: quiz.description || '',
      imageUrl,
      thumbnailUrl: quizThumbnailUrl(imageUrl),
      xpReward: quiz.rewardXp ?? 50,
      difficulty: quiz.difficulty || 'medium',
      categoryId: quiz.categoryId?.toString() || null,
      category: category
        ? {
            id: category._id.toString(),
            name: category.name || category.title || category.slug || null,
            slug: category.slug || null,
          }
        : null,
      questionCount: questions.length,
      isPremium: Boolean(quiz.isPremium),
      passage: resolveQuizPassage(questions.map((q) => ({ bibleReference: q.bibleReference }))),
      // Additive: the Amsterdam day this pick belongs to and when it stops being valid.
      dayKey,
      expiresAt: nextAmsterdamMidnight(now).toISOString(),
    };

    cached = { dayKey, expiresAt: Date.now() + CACHE_TTL_MS, body };
    return respond(body, now);
  } catch (error) {
    console.error('Mobile API - Quiz of the day error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function OPTIONS() {
  return NextResponse.json(
    {},
    {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      },
    }
  );
}
