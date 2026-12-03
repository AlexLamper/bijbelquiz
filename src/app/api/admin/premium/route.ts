import { NextResponse } from 'next/server';

import { requireAdmin, serverError } from '@/lib/admin/api-auth';
import { getPremiumOverview, listPremiumAccounts, readPremiumFilter } from '@/lib/admin/premium-overview';

export const dynamic = 'force-dynamic';

/**
 * Who has Premium right now and how, with the account list for one bucket.
 * Contract: docs/setup/admin-api.md (8). Backs `/beheer/premium` on the
 * website and the Premium section of the app's Beheer screen.
 *
 * `?filter=` picks the bucket (`all` by default, or `paid`, `trial`,
 * `lifetime`, `group`, `manual`, `none`); `q`, `test`, `sort`, `order`, `page`
 * and `pageSize` work as on `/api/admin/users`.
 */
export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  try {
    const params = new URL(req.url).searchParams;
    const filter = readPremiumFilter(params.get('filter'));
    const [overview, accounts] = await Promise.all([getPremiumOverview(), listPremiumAccounts(filter, params)]);
    return NextResponse.json({ ...overview, ...accounts });
  } catch (error) {
    return serverError('ADMIN_PREMIUM', error);
  }
}
