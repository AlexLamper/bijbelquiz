'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Clock } from 'lucide-react';

import { t } from '@/i18n';

/** "9u 12m", "12m" or "minder dan 1m" for a number of seconds (worded per language). */
export function formatRemaining(seconds: number): string {
  const minutes = Math.floor(Math.max(0, seconds) / 60);
  if (minutes < 1) return t('browse.dash.lessThanMin');
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? t('browse.dash.timeHm', { h: hours, m: minutes % 60 }) : t('browse.dash.timeM', { m: minutes });
}

/**
 * "Nieuwe quiz over 9u 12m": counts down to the moment the quiz of the day
 * changes (Amsterdam midnight). `initialSeconds` is computed on the server so
 * the first paint matches; the clock then ticks once a minute and refreshes
 * the page when the day turns over, so the new quiz shows up by itself.
 */
export function NextQuizCountdown({ endsAt, initialSeconds }: { endsAt: string; initialSeconds: number }) {
  const router = useRouter();
  const [seconds, setSeconds] = React.useState(initialSeconds);

  React.useEffect(() => {
    const end = new Date(endsAt).getTime();
    const tick = () => {
      const left = Math.round((end - Date.now()) / 1000);
      setSeconds(left);
      if (left <= 0) router.refresh();
    };
    tick();
    const timer = window.setInterval(tick, 60_000);
    return () => window.clearInterval(timer);
  }, [endsAt, router]);

  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold text-ink-muted">
      <Clock className="size-3.5" strokeWidth={2.2} aria-hidden="true" />
      {t('browse.dash.nextIn', { time: formatRemaining(seconds) })}
    </span>
  );
}
