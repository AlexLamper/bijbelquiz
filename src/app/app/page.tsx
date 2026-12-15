import type { Metadata } from 'next';
import Link from 'next/link';

import { StoreBadges } from '@/components/bq/StoreBadges';

/**
 * /app - the bio link for TikTok/Instagram. Phones and desktops never see this
 * page: src/proxy.ts redirects them (src/lib/mobile-platform.ts appLinkTarget) -
 * an iPhone to the App Store, an Android phone to Google Play, everything else
 * to "/". It is what link-preview bots, `?toon=1` and an empty user agent get,
 * so shared links keep a proper "Download de app" card.
 *
 * noindex: two badges and a tagline is thin content.
 */
export const metadata: Metadata = {
  title: 'Download de BijbelQuiz app',
  robots: { index: false, follow: true },
};

export default function AppDownloadPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-5 py-16 text-center">
      <h1 className="text-2xl font-extrabold tracking-tight">BijbelQuiz</h1>
      <p className="mx-auto mt-2 max-w-[26rem] text-sm leading-relaxed">
        Download de app en speel verder waar je gebleven was.
      </p>
      <StoreBadges size="lg" className="mt-8 flex-col items-center" />
      <Link href="/" className="mt-10 inline-block text-sm font-semibold no-underline">
        Liever eerst rondkijken op bijbelquiz.com
      </Link>
    </main>
  );
}
