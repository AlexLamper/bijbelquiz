import * as React from 'react';
import Link from 'next/link';

import { Avatar, Button, FlameIcon, ProgressBar, QuizCover, quizMeta } from '@/components/bq';
import { t } from '@/i18n';
import { playHref, type BrowseBook, type BrowseQuiz } from '@/lib/quiz-browse-shape';
import { BookIcon, SwordsIcon } from './illustrations';
import { NextQuizCountdown } from './NextQuizCountdown';

const nl = new Intl.NumberFormat(t('bq.header.numberLocale'));

/* ── Quiz van de dag ─────────────────────────────────────────────────────── */

/** Compact daily card: square cover with the pill, kicker, title, meta, play button and the clock. */
export function QuizOfTheDayCard({ quiz, endsAt, secondsLeft }: { quiz: BrowseQuiz; endsAt: string; secondsLeft: number }) {
  const meta = quizMeta(quiz.questionCount);
  return (
    <section
      aria-label={t('browse.dash.quizOfDay')}
      className="flex min-w-0 gap-4 rounded-[16px] border border-line bg-card p-4 max-m:gap-3.5 m:min-h-[180px] m:gap-6"
    >
      <span className="relative block size-[112px] shrink-0 self-start overflow-hidden rounded-[12px] m:size-[148px]">
        <QuizCover
          title={quiz.title}
          imageUrl={quiz.cover}
          seed={quiz.slug}
          inset={false}
          className="size-full !aspect-square !rounded-[12px]"
        />
        <span className="absolute bottom-2 left-2 rounded-full bg-white/95 px-2 py-[3px] text-[10px] font-black uppercase leading-none tracking-[0.06em] text-gold-text">
          {t('browse.dash.quizOfDay')}
        </span>
      </span>
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 py-0.5">
        <div className="flex min-w-0 flex-col gap-1">
          {quiz.reference && <span className="truncate text-xs font-black uppercase tracking-[0.08em] text-lapis">{quiz.reference}</span>}
          <h2 className="m-0 line-clamp-2 text-[20px] leading-[25px] m:text-[22px] m:leading-[27px]">{quiz.title}</h2>
          <span className="text-sm font-semibold text-ink-muted">
            {meta}
            {quiz.rewardXp > 0 && (
              <>
                {meta ? ' · ' : ''}
                <span className="font-extrabold text-gold-text">+{quiz.rewardXp} XP</span>
              </>
            )}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button href={playHref(quiz)} size="md">
            {t('browse.dash.playNow')}
          </Button>
          <NextQuizCountdown endsAt={endsAt} initialSeconds={secondsLeft} />
        </div>
      </div>
    </section>
  );
}

/* ── Level, XP en reeks ──────────────────────────────────────────────────── */

export interface LevelSummary {
  level: number;
  title: string;
  xp: number;
  /** XP at which the next level starts; null at the highest level. */
  nextLevelXp: number | null;
  /** 0..100 */
  progress: number;
  toNext: number | null;
  streak: number;
  quizzesPlayed: number;
}

const RING_SIZE = 104;
const RING_STROKE = 10;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/** "Jouw niveau": progress ring around the level number, level title, XP line and the streak. */
export function LevelCard({ summary }: { summary: LevelSummary }) {
  const { level, title, xp, nextLevelXp, progress, toNext, streak, quizzesPlayed } = summary;
  const fraction = Math.min(1, Math.max(0, progress / 100));
  return (
    <section aria-label={t('browse.dash.yourLevel')} className="flex min-w-0 items-center gap-5 rounded-[16px] border border-line bg-card p-4 m:min-h-[180px] m:px-5">
      <div
        role="progressbar"
        aria-label={toNext === null ? t('browse.dash.highestLevel') : t('browse.dash.progressToLevel', { level: level + 1 })}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(fraction * 100)}
        className="relative shrink-0"
        style={{ width: RING_SIZE, height: RING_SIZE }}
      >
        <svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`} className="-rotate-90" aria-hidden="true">
          <circle cx={RING_SIZE / 2} cy={RING_SIZE / 2} r={RING_RADIUS} fill="none" stroke="var(--track-soft)" strokeWidth={RING_STROKE} />
          <circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RING_RADIUS}
            fill="none"
            stroke="var(--lapis)"
            strokeWidth={RING_STROKE}
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={RING_CIRCUMFERENCE * (1 - fraction)}
          />
        </svg>
        <span className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-[32px] font-semibold leading-none text-lapis">{level}</span>
          <span className="mt-0.5 text-[10px] font-extrabold uppercase tracking-[0.08em] text-ink-muted">{t('browse.dash.levelWord')}</span>
        </span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-ink-muted">{t('browse.dash.yourLevel')}</span>
        <span className="truncate font-display text-xl font-semibold leading-6">{title}</span>
        <span className="text-[13px] font-bold text-ink-muted">
          {nextLevelXp === null ? (
            <>
              <b className="text-ink">{nl.format(xp)}</b> XP · {t('browse.dash.maxReached')}
            </>
          ) : (
            <>
              <b className="text-ink">{nl.format(xp)}</b> / {nl.format(nextLevelXp)} XP · {t('browse.dash.xpLeft', { left: nl.format(toNext ?? 0) })}
            </>
          )}
        </span>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line-soft pt-2.5 text-[13px] font-extrabold">
          <span className="flex items-center gap-1.5">
            <FlameIcon size={16} className="shrink-0 text-coral" />
            {t(streak === 1 ? 'browse.dash.streakOne' : 'browse.dash.streakMany', { count: nl.format(streak) })}
          </span>
          <span className="flex items-center gap-1.5 text-ink-muted">
            <BookIcon size={16} className="shrink-0 text-lapis" />
            {t('browse.dash.playedCount', { count: nl.format(quizzesPlayed) })}
          </span>
        </div>
      </div>
    </section>
  );
}

/* ── Verder spelen ───────────────────────────────────────────────────────── */

/**
 * The next quiz in the book the player is working through, as a compact
 * horizontal card with the book's progress (quizzes played of the book; the
 * site keeps no half-played quizzes).
 */
export function ContinueBookCard({ next, book, played, total, allHref, compact = false }: { next: BrowseQuiz; book: BrowseBook; played: number; total: number; allHref: string; compact?: boolean }) {
  const detail = [book.title, next.chapterFrom ? t('browse.dash.chapter', { chapter: next.chapterFrom }) : null].filter(Boolean).join(' · ');
  return (
    <section className={compact ? 'flex w-full flex-col gap-2 min-[820px]:w-[360px] min-[820px]:shrink-0' : 'flex flex-col gap-3'}>
      <div className="flex items-baseline justify-between gap-3">
        {compact ? (
          <h2 className="m-0 font-sans text-[13px] font-extrabold uppercase leading-5 tracking-wide text-ink-muted">{t('browse.dash.continue')}</h2>
        ) : (
          <h2 className="m-0 text-[22px] leading-7">{t('browse.dash.continue')}</h2>
        )}
        <Link href={allHref} className={compact ? 'whitespace-nowrap text-[13px] font-extrabold no-underline' : 'whitespace-nowrap text-[15px] font-extrabold no-underline'}>
          {t('browse.dash.allIn', { book: book.title })}
        </Link>
      </div>
      <div className={compact ? 'grid grid-cols-1' : 'grid grid-cols-1 gap-3 min-[560px]:grid-cols-2 lg:grid-cols-3'}>
        <Link
          href={playHref(next)}
          className="flex min-w-0 items-center gap-3.5 rounded-[14px] border border-line bg-card p-3 text-ink no-underline transition-colors hover:border-input-line hover:text-ink"
        >
          <QuizCover title={next.title} imageUrl={next.cover} seed={next.slug} inset={false} className="size-14 shrink-0 !aspect-square" />
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="truncate font-display text-base font-semibold leading-5">{next.title}</span>
            <span className="truncate text-xs font-bold text-lapis-text">{detail}</span>
            <span className="flex items-center gap-2">
              <ProgressBar value={total ? played / total : 0} tone="green" label={t('browse.dash.bookProgress', { played, total, book: book.title })} className="flex-1" />
              <span className="text-xs font-extrabold text-ink-muted">
                {played}/{total}
              </span>
            </span>
          </span>
        </Link>
      </div>
    </section>
  );
}

/* ── Duel: jouw beurt ────────────────────────────────────────────────────── */

export interface DuelTurn {
  id: string;
  opponentName: string;
  myScore: number;
  opponentScore: number;
  round: number;
}

export function DuelTurnCard({ duel }: { duel: DuelTurn }) {
  return (
    <section
      aria-label={t('browse.dash.duelAria', { name: duel.opponentName })}
      className="flex items-center gap-3 rounded-[16px] border-[1.5px] border-coral-line bg-card px-4 py-3.5"
    >
      <span className="relative shrink-0">
        <Avatar name={duel.opponentName} tone="coral" size={46} />
        <span
          aria-hidden="true"
          className="absolute -bottom-1 -right-1 flex size-[22px] items-center justify-center rounded-full border-2 border-card bg-card text-coral-strong shadow-[0_0_0_1px_var(--coral-line)]"
        >
          <SwordsIcon size={12} />
        </span>
      </span>
      <span className="flex min-w-0 flex-grow flex-col gap-0.5">
        <span className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-[0.06em] text-coral-text">
          <span aria-hidden="true" className="size-[7px] rounded-full bg-coral ring-[3px] ring-coral-tint" />
          {t('browse.dash.yourTurn')}
        </span>
        <span className="truncate text-base font-extrabold">{t('browse.dash.waiting', { name: duel.opponentName })}</span>
        <span className="whitespace-nowrap text-[13px] font-semibold text-ink-muted">
          {t('browse.dash.duelLine', { mine: duel.myScore, theirs: duel.opponentScore, round: duel.round })}
        </span>
      </span>
      <Button href={`/duels/${duel.id}`} variant="danger" size="md" className="shrink-0" aria-label={t('browse.dash.playTurnAria', { name: duel.opponentName })}>
        {t('browse.dash.play')}
      </Button>
    </section>
  );
}
