import { User, connectDB } from '@/database';
import { getInternalAccountIds } from '@/lib/analytics/internal-accounts';
import {
  anyPremiumFilter,
  listAdminUsers,
  readUserListQuery,
  type AdminUserRow,
  type UserListQuery,
  type UserListResult,
} from '@/lib/admin/users';
import { premiumBreakdown, PREMIUM_STATUS_FIELDS, type PremiumBreakdown, type PremiumStatusUser } from '@/lib/admin/premium-status';
import { isPremiumFilter, type PremiumFilter } from '@/lib/admin/premium-kind-labels';

/**
 * The Premium page in beheer (`/beheer/premium`, and `/api/admin/premium` for
 * the app): who has Premium right now, how they have it, whether money came
 * in, and who has none at all.
 *
 * Everything is derived from the same loaders the rest of beheer uses, so the
 * numbers here cannot drift from the overview card: `premiumBreakdown` for the
 * counts and `listAdminUsers` for the rows (its `premium.status` already says
 * trial / paid / lifetime / group / manual, through which channel, on which
 * plan and until when).
 *
 * Test and reviewer accounts are left out of the counts, as in every other
 * Premium figure; the list shows them unless `test=exclude` says otherwise and
 * marks them with a label.
 */

export interface PremiumOverview {
  generatedAt: string;
  /** Every account, test accounts included. */
  totalAccounts: number;
  /** Test/reviewer accounts, left out of every figure below. */
  internalExcluded: number;
  /** `totalAccounts` minus the test accounts: the customers. */
  realAccounts: number;
  /** Real accounts with Premium now (same as `byKind.total`). */
  withPremium: number;
  /** Real accounts with no Premium at all right now. */
  withoutPremium: number;
  /** Of those with Premium: the ones that really paid (charged subscription or lifetime). */
  paying: number;
  /** A running subscription, trial included: what stops if it is not renewed. */
  subscriptions: number;
  byKind: PremiumBreakdown;
}

export async function getPremiumOverview(now: Date = new Date()): Promise<PremiumOverview> {
  await connectDB();
  const [totalAccounts, internalIds, premiumUsers] = await Promise.all([
    User.countDocuments({}),
    getInternalAccountIds(),
    User.find(anyPremiumFilter(now)).select(PREMIUM_STATUS_FIELDS).lean<Array<PremiumStatusUser & { _id: unknown }>>(),
  ]);
  const internal = new Set(internalIds.map(String));
  const byKind = await premiumBreakdown(premiumUsers, internal, now);
  const realAccounts = Math.max(0, totalAccounts - internal.size);
  return {
    generatedAt: now.toISOString(),
    totalAccounts,
    internalExcluded: internal.size,
    realAccounts,
    withPremium: byKind.total,
    withoutPremium: Math.max(0, realAccounts - byKind.total),
    paying: byKind.paid.total + byKind.lifetime,
    subscriptions: byKind.paid.total + byKind.trial.total,
    byKind,
  };
}

/** `?filter=` on the Premium page, with `all` for no filter. */
export function readPremiumFilter(value: unknown): PremiumFilter {
  const first = Array.isArray(value) ? value[0] : value;
  return isPremiumFilter(first) ? first : 'all';
}

/**
 * The user-list query for one bucket. `all` is every account with Premium,
 * `none` every account without, and a kind is that kind alone.
 */
export function premiumListQuery(
  filter: PremiumFilter,
  input: URLSearchParams | Record<string, string | string[] | undefined>,
): UserListQuery {
  const base = readUserListQuery(input);
  const query: UserListQuery = { ...base, source: null, kind: null, premium: null };
  if (filter === 'none') query.premium = 'no';
  else if (filter === 'all') query.premium = 'yes';
  else query.kind = filter;
  // Newest Premium first reads better here than newest account; `sort` in the
  // URL still wins, so a column header keeps working.
  const sorted = input instanceof URLSearchParams ? input.get('sort') : input.sort;
  if (!sorted) query.sort = filter === 'none' ? 'createdAt' : 'premiumUntil';
  return query;
}

export interface PremiumAccountList extends UserListResult {
  filter: PremiumFilter;
}

export async function listPremiumAccounts(
  filter: PremiumFilter,
  input: URLSearchParams | Record<string, string | string[] | undefined>,
  now: Date = new Date(),
): Promise<PremiumAccountList> {
  const result = await listAdminUsers(premiumListQuery(filter, input), now);
  return { ...result, filter };
}

export type { AdminUserRow };
