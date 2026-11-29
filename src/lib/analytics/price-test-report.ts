import { AnalyticsEvent, connectDB } from '@/database';
import { CONTROL_ARM, PRICE_ARM_IDS, PRICE_ARMS, PRICE_TEST_ID, type PriceArmId } from '@/lib/price-test';

import { getInternalAccountIds } from './internal-accounts';

/**
 * The price test, per arm (`src/lib/price-test.ts`): how many people saw a
 * paywall, how many bought, and - the number that decides it - what an
 * average paywall visitor is worth in each arm.
 *
 * A cheaper arm almost always converts better; the question is whether it
 * converts *enough* better to make up for the lower price. So the headline is
 * "jaarwaarde per bezoeker": every purchase or trial start counted at one year
 * of its plan at that arm's list price (monthly x 12, yearly, lifetime once),
 * divided by the visitors. It is an estimate - not every monthly buyer stays a
 * year, not every trial converts - but it is the same estimate for every arm,
 * which is all a comparison needs. The money actually charged so far sits
 * next to it.
 *
 * Read only from `AnalyticsEvent`: every event of the test carries
 * `props.priceTest` and `props.arm`. Test and review accounts are left out.
 */

export type PriceTestPlatform = 'web' | 'app';

export interface PriceArmRow {
  arm: PriceArmId;
  label: string;
  platform: PriceTestPlatform;
  /** Distinct people (account or guest id) who saw a paywall. */
  visitors: number;
  checkouts: number;
  /** Distinct buyers who paid straight away. */
  buyers: number;
  /** Distinct trial starts. */
  trials: number;
  trialsConverted: number;
  /** (buyers + trials) / visitors, 0-100. */
  conversionRate: number;
  /** Cents actually charged (purchase events only). */
  revenueCents: number;
  /** One year of every purchase and trial at list price, in cents. */
  yearValueCents: number;
  yearValuePerVisitorCents: number;
  plans: Record<'monthly' | 'yearly' | 'lifetime', number>;
  /** Against the control arm on the same platform; null for control or too little data. */
  vsControl: {
    /** Relative change of the conversion rate, percent. */
    conversionLift: number | null;
    /** Relative change of the year value per visitor, percent. */
    valueLift: number | null;
    /** Chance this arm's conversion rate is really higher, 0-100 (normal approximation). */
    chanceBetter: number | null;
  } | null;
}

export interface PriceTestReport {
  testId: string;
  since: Date | null;
  rows: PriceArmRow[];
  /** Website visitors each arm needs before a ~30% difference in conversion shows reliably. */
  neededPerArm: number;
  enoughData: boolean;
}

const EVENTS = ['paywall_shown', 'checkout_started', 'purchase_completed', 'trial_started', 'trial_converted'];

/** Rough sample size per arm for an 80%-power test of a 30% relative lift at this base rate. */
export function visitorsNeeded(baseRatePct: number, relativeLift = 0.3): number {
  const p1 = Math.max(0.001, Math.min(0.999, baseRatePct / 100));
  const p2 = Math.min(0.999, p1 * (1 + relativeLift));
  const z = 1.96 + 0.84;
  const pBar = (p1 + p2) / 2;
  const n = (z * z * 2 * pBar * (1 - pBar)) / ((p2 - p1) * (p2 - p1));
  return Math.ceil(n);
}

/** Standard normal CDF (Abramowitz-Stegun 7.1.26). */
export function normalCdf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-(x * x) / 2);
  return x >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

/**
 * Chance that arm B's true conversion rate beats arm A's, from two Beta(1+k,
 * 1+n-k) posteriors approximated as normals. Null below a handful of visitors.
 */
export function chanceBetter(a: { conversions: number; visitors: number }, b: { conversions: number; visitors: number }): number | null {
  if (a.visitors < 20 || b.visitors < 20) return null;
  const post = (k: number, n: number) => {
    const alpha = 1 + k;
    const beta = 1 + Math.max(0, n - k);
    const mean = alpha / (alpha + beta);
    const variance = (alpha * beta) / ((alpha + beta) ** 2 * (alpha + beta + 1));
    return { mean, variance };
  };
  const pa = post(a.conversions, a.visitors);
  const pb = post(b.conversions, b.visitors);
  const z = (pb.mean - pa.mean) / Math.sqrt(pa.variance + pb.variance);
  return Math.round(normalCdf(z) * 1000) / 10;
}

/** One year of a plan at an arm's list price, in cents. */
export function yearValueOf(arm: PriceArmId, plan: string): number {
  const cents = PRICE_ARMS[arm].cents;
  if (plan === 'monthly') return cents.monthly * 12;
  if (plan === 'lifetime') return cents.lifetime;
  return cents.yearly;
}

function lift(value: number, base: number): number | null {
  if (!(base > 0)) return null;
  return Math.round(((value - base) / base) * 1000) / 10;
}

interface Bucket {
  _id: { name: string; arm: string; platform: PriceTestPlatform; plan: string | null };
  people: string[];
  amountCents: number;
  first: Date;
}

export async function getPriceTestReport(testId: string = PRICE_TEST_ID): Promise<PriceTestReport> {
  await connectDB();
  const internal = await getInternalAccountIds();

  const buckets = await AnalyticsEvent.aggregate<Bucket>([
    {
      $match: {
        name: { $in: EVENTS },
        'props.priceTest': testId,
        ...(internal.length > 0 ? { userId: { $nin: internal } } : {}),
      },
    },
    {
      $group: {
        _id: {
          name: '$name',
          arm: '$props.arm',
          platform: { $cond: [{ $eq: ['$platform', 'web'] }, 'web', 'app'] },
          plan: { $ifNull: ['$props.plan', null] },
        },
        people: { $addToSet: { $ifNull: [{ $toString: '$userId' }, '$anonymousId'] } },
        amountCents: { $sum: { $ifNull: ['$props.amountCents', 0] } },
        first: { $min: '$createdAt' },
      },
    },
  ]);

  let since: Date | null = null;
  const rows: PriceArmRow[] = [];

  for (const platform of ['web', 'app'] as const) {
    for (const arm of PRICE_ARM_IDS) {
      const mine = buckets.filter((bucket) => bucket._id.arm === arm && bucket._id.platform === platform);
      const people = (name: string) => {
        const set = new Set<string>();
        for (const bucket of mine) if (bucket._id.name === name) for (const who of bucket.people) if (who) set.add(who);
        return set.size;
      };
      for (const bucket of mine) if (!since || bucket.first < since) since = bucket.first;

      const plans = { monthly: 0, yearly: 0, lifetime: 0 };
      let yearValueCents = 0;
      let revenueCents = 0;
      for (const bucket of mine) {
        if (bucket._id.name !== 'purchase_completed' && bucket._id.name !== 'trial_started') continue;
        const plan = bucket._id.plan === 'yearly' || bucket._id.plan === 'lifetime' ? bucket._id.plan : 'monthly';
        const count = bucket.people.length;
        plans[plan] += count;
        yearValueCents += count * yearValueOf(arm, plan);
        if (bucket._id.name === 'purchase_completed') revenueCents += bucket.amountCents;
      }

      const visitors = people('paywall_shown');
      const buyers = people('purchase_completed');
      const trials = people('trial_started');
      rows.push({
        arm,
        label: PRICE_ARMS[arm].label,
        platform,
        visitors,
        checkouts: people('checkout_started'),
        buyers,
        trials,
        trialsConverted: people('trial_converted'),
        conversionRate: visitors > 0 ? Math.round(((buyers + trials) / visitors) * 1000) / 10 : 0,
        revenueCents,
        yearValueCents,
        yearValuePerVisitorCents: visitors > 0 ? Math.round(yearValueCents / visitors) : 0,
        plans,
        vsControl: null,
      });
    }
  }

  for (const row of rows) {
    if (row.arm === CONTROL_ARM) continue;
    const control = rows.find((other) => other.arm === CONTROL_ARM && other.platform === row.platform);
    if (!control) continue;
    row.vsControl = {
      conversionLift: lift(row.conversionRate, control.conversionRate),
      valueLift: lift(row.yearValuePerVisitorCents, control.yearValuePerVisitorCents),
      chanceBetter: chanceBetter(
        { conversions: control.buyers + control.trials, visitors: control.visitors },
        { conversions: row.buyers + row.trials, visitors: row.visitors },
      ),
    };
  }

  const web = rows.filter((row) => row.platform === 'web');
  const controlWeb = web.find((row) => row.arm === CONTROL_ARM);
  const needed = visitorsNeeded(controlWeb && controlWeb.conversionRate > 0 ? controlWeb.conversionRate : 3);
  const enoughData = web.every((row) => row.visitors >= needed);

  return { testId, since, rows, neededPerArm: needed, enoughData };
}
