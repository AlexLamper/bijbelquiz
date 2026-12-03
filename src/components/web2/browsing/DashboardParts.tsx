import * as React from 'react';
import Link from 'next/link';
import { BookOpen, ChevronRight, Crown, Cross, ScrollText } from 'lucide-react';

import { Avatar, Button, FlameIcon, ProgressBar, QuizCover, quizMeta } from '@/components/bq';
import { cn } from '@/lib/utils';
import { playHref, type BrowseBook, type BrowseQuiz } from '@/lib/quiz-browse-shape';
import { BookIcon, SwordsIcon } from './illustrations';
import { NextQuizCountdown } from './NextQuizCountdown';

const nl = new Intl.NumberFormat('nl-NL');

/* ── Quiz van de dag ─────────────────────────────────────────────────────── */

/** Compact daily card: square cover with the pill, kicker, title, meta, play button and the clock. */
export function QuizOfTheDayCard({ quiz, endsAt, secondsLeft }: { quiz: BrowseQuiz; endsAt: string; secondsLeft: number }) {
  const meta = quizMeta(quiz.questionCount);
  return (
    <section
      aria-label="Quiz van de dag"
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
          Quiz van de dag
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
            Speel nu
          </Button>
          <NextQuizCountdown endsAt={endsAt} initialSeconds={secondsLeft} />
        </div>
      </div>
    </section>
  );
}

/* ── Kies een onderwerp ──────────────────────────────────────────────────── */

export interface TopicTile {
  key: 'ot' | 'nt' | 'algemeen' | 'themas';
  title: string;
  detail: string;
  href: string;
}

const TOPIC_LOOK: Record<TopicTile['key'], { circle: string; icon: React.ReactNode }> = {
  ot: { circle: 'bg-green-tint text-green-text', icon: <ScrollText className="size-[18px]" strokeWidth={2.2} aria-hidden="true" /> },
  nt: { circle: 'bg-lapis-wash text-lapis-text', icon: <Cross className="size-[18px]" strokeWidth={2.2} aria-hidden="true" /> },
  algemeen: { circle: 'bg-gold-tint text-gold-text', icon: <BookOpen className="size-[18px]" strokeWidth={2.2} aria-hidden="true" /> },
  themas: { circle: 'bg-coral-tint text-coral-text', icon: <Crown className="size-[18px]" strokeWidth={2.2} aria-hidden="true" /> },
};

export function TopicTiles({ tiles }: { tiles: TopicTile[] }) {
  if (tiles.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="m-0 text-[22px] leading-7">Kies een onderwerp</h2>
      <div className="grid grid-cols-1 gap-2.5 min-[480px]:grid-cols-2 m:grid-cols-4">
        {tiles.map((tile) => {
          const look = TOPIC_LOOK[tile.key];
          return (
            <Link
              key={tile.key}
              href={tile.href}
              className="flex h-14 min-w-0 items-center gap-3 rounded-[14px] border border-line bg-card px-3.5 text-ink no-underline transition-colors hover:border-input-line hover:text-ink"
            >
              <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full', look.circle)}>{look.icon}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[15px] font-extrabold leading-[19px]">{tile.title}</span>
                <span className="truncate text-xs font-bold leading-4 text-ink-muted">{tile.detail}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-ink-muted" strokeWidth={2.4} aria-hidden="true" />
            </Link>
          );
        })}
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
    <section aria-label="Jouw niveau" className="flex min-w-0 items-center gap-5 rounded-[16px] border border-line bg-card p-4 m:min-h-[180px] m:px-5">
      <div
        role="progressbar"
        aria-label={toNext === null ? 'Hoogste level' : `Voortgang naar level ${level + 1}`}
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
          <span className="mt-0.5 text-[10px] font-extrabold uppercase tracking-[0.08em] text-ink-muted">Niveau</span>
        </span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-ink-muted">Jouw niveau</span>
        <span className="truncate font-display text-xl font-semibold leading-6">{title}</span>
        <span className="text-[13px] font-bold text-ink-muted">
          {nextLevelXp === null ? (
            <>
              <b className="text-ink">{nl.format(xp)}</b> XP · hoogste level bereikt
            </>
          ) : (
            <>
              <b className="text-ink">{nl.format(xp)}</b> / {nl.format(nextLevelXp)} XP · nog {nl.format(toNext ?? 0)}
            </>
          )}
        </span>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line-soft pt-2.5 text-[13px] font-extrabold">
          <span className="flex items-center gap-1.5">
            <FlameIcon size={16} className="shrink-0 text-coral" />
            {nl.format(streak)} {streak === 1 ? 'dag' : 'dagen'} op rij
          </span>
          <span className="flex items-center gap-1.5 text-ink-muted">
            <BookIcon size={16} className="shrink-0 text-lapis" />
            {nl.format(quizzesPlayed)} gespeeld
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
  const detail = [book.title, next.chapterFrom ? `Hoofdstuk ${next.chapterFrom}` : null].filter(Boolean).join(' · ');
  return (
    <section className={compact ? 'flex w-full flex-col gap-2 min-[820px]:w-[360px] min-[820px]:shrink-0' : 'flex flex-col gap-3'}>
      <div className="flex items-baseline justify-between gap-3">
        {compact ? (
          <h2 className="m-0 font-sans text-[13px] font-extrabold uppercase leading-5 tracking-wide text-ink-muted">Verder spelen</h2>
        ) : (
          <h2 className="m-0 text-[22px] leading-7">Verder spelen</h2>
        )}
        <Link href={allHref} className={compact ? 'whitespace-nowrap text-[13px] font-extrabold no-underline' : 'whitespace-nowrap text-[15px] font-extrabold no-underline'}>
          Alles in {book.title}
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
              <ProgressBar value={total ? played / total : 0} tone="green" label={`${played} van ${total} quizzen uit ${book.title} gespeeld`} className="flex-1" />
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
      aria-label={`Duel met ${duel.opponentName}, jouw beurt`}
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
          JOUW BEURT
        </span>
        <span className="truncate text-base font-extrabold">{duel.opponentName} wacht op jou</span>
        <span className="whitespace-nowrap text-[13px] font-semibold text-ink-muted">
          Duel · {duel.myScore} - {duel.opponentScore} · ronde {duel.round}
        </span>
      </span>
      <Button href={`/duels/${duel.id}`} variant="danger" size="md" className="shrink-0" aria-label={`Speel je beurt tegen ${duel.opponentName}`}>
        Speel
      </Button>
    </section>
  );
}
