import { NextResponse } from 'next/server';

import { getMobileUserId } from '@/lib/mobile-auth';
import { PRICE_ARMS, PRICE_TEST_ID } from '@/lib/price-test';
import { resolvePriceArm } from '@/lib/price-test-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/mobile/price-test?subject=<install id>
 *
 * Which RevenueCat offering the app should show (the price test, see
 * `src/lib/price-test.ts`). Signed in: the account's arm, assigned and stored
 * on the first call - the same arm the website uses. A guest: the arm their
 * install id hashes to, so they keep it after signing up (the first signed-in
 * call stores exactly that arm, when the install id is sent along).
 *
 * `offering: null` means "show the current offering". `running: false` means
 * the test is not splitting players in the app (`PRICE_TEST_APP` off, or a
 * winner was set); the app then sends no arm with its events. With a winner
 * set, `offering` names the winner's offering (or make that offering current
 * in RevenueCat, which has the same effect for builds that ignore this).
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const subject = (url.searchParams.get('subject') || '').trim().slice(0, 80) || null;
  const userId = getMobileUserId(req);

  const resolved = await resolvePriceArm({ userId, subject, surface: 'app' });
  const arm = PRICE_ARMS[resolved.arm];

  return NextResponse.json(
    {
      test: PRICE_TEST_ID,
      running: resolved.running,
      arm: arm.id,
      // `null`: use the current offering.
      offering: resolved.arm === 'controle' ? null : arm.rcOffering,
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
