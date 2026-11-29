/**
 * The Premium price test: which price a player is offered, and how that is
 * decided. Pure and client-safe - no database, no Stripe. The server half
 * (reading and storing a player's arm) is `price-test-server.ts`.
 *
 * Three arms, the same three plans in each, only the amounts differ:
 *
 *   controle  €5,99 / maand   €39,99 / jaar   €74,99 levenslang  (today's prices)
 *   laag      €3,99 / maand   €24,99 / jaar   €49,99 levenslang  ("minder dan €1 per week")
 *   hoog      €7,99 / maand   €49,99 / jaar   €89,99 levenslang  ("minder dan €2 per week")
 *
 * Yearly and lifetime move with the monthly price, so the ladder keeps the
 * same shape in every arm (yearly ~45-50% under twelve months). Testing only
 * the monthly amount would mostly test how many people pick yearly instead.
 *
 * How a player gets an arm:
 *  - once per test, at random (weighted), then never again: the arm is stored
 *    on the account (`User.priceTests`) and in a cookie for guests, so the
 *    same person sees the same price on every visit, on the website and in
 *    the app;
 *  - a guest's cookie arm is adopted by the account when they sign up, so
 *    signing up never changes the price they were just shown.
 *
 * Switches (environment):
 *  - `PRICE_TEST=on`              run the test on the website (default: off,
 *                                 everybody gets `controle`)
 *  - `PRICE_TEST_APP=on`          also run it in the app (needs the RevenueCat
 *                                 offerings, see docs/setup/prijstest.md)
 *  - `PRICE_TEST_WINNER=<arm>`    end the test: everybody gets that arm
 *  - `PRICE_TEST_WEIGHTS=1,1,1`   share of new players per arm, in arm order
 *
 * Every arm charges exactly what it shows; nothing here invents a "was" price.
 */

// Types only: `stripe-plans.ts` imports this file, and `premium-offer.ts`
// imports `stripe-plans.ts`, so a value import here would close a cycle.
import type { PremiumPlanId, PremiumPriceLabels } from './premium-offer';

/** Same order as `PREMIUM_PLAN_IDS` in premium-offer.ts. */
const PLAN_IDS: readonly PremiumPlanId[] = ['yearly', 'monthly', 'lifetime'];

function euroLabel(cents: number): string {
  return `€${(cents / 100).toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Changing this starts a new test: everybody is assigned again. */
export const PRICE_TEST_ID = 'bq-prijs-1';

export const PRICE_ARM_IDS = ['controle', 'laag', 'hoog'] as const;
export type PriceArmId = (typeof PRICE_ARM_IDS)[number];

export const CONTROL_ARM: PriceArmId = 'controle';

export interface PriceArm {
  id: PriceArmId;
  /** For the beheer page. */
  label: string;
  /** Default share of new players (overridden by `PRICE_TEST_WEIGHTS`). */
  weight: number;
  /** List prices in cents; Stripe's own amount wins when it can be read. */
  cents: Record<PremiumPlanId, number>;
  /** Environment variables holding this arm's Stripe price ids. */
  stripeEnv: Record<PremiumPlanId, string>;
  /** RevenueCat offering the app shows for this arm. */
  rcOffering: string;
  /**
   * Suffix of this arm's store product ids (`bijbelquiz_premium_monthly_laag`).
   * Empty for the control arm, which keeps today's products.
   */
  productSuffix: string;
}

export const PRICE_ARMS: Readonly<Record<PriceArmId, PriceArm>> = {
  controle: {
    id: 'controle',
    label: 'Controle (huidige prijs)',
    weight: 1,
    cents: { monthly: 599, yearly: 3999, lifetime: 7499 },
    stripeEnv: {
      monthly: 'STRIPE_PRICE_MONTHLY',
      yearly: 'STRIPE_PRICE_YEARLY',
      lifetime: 'STRIPE_PRICE_LIFETIME',
    },
    rcOffering: 'default',
    productSuffix: '',
  },
  laag: {
    id: 'laag',
    label: 'Laag (€1 per week)',
    weight: 1,
    cents: { monthly: 399, yearly: 2499, lifetime: 4999 },
    stripeEnv: {
      monthly: 'STRIPE_PRICE_MONTHLY_LAAG',
      yearly: 'STRIPE_PRICE_YEARLY_LAAG',
      lifetime: 'STRIPE_PRICE_LIFETIME_LAAG',
    },
    rcOffering: 'prijs_laag',
    productSuffix: '_laag',
  },
  hoog: {
    id: 'hoog',
    label: 'Hoog (€2 per week)',
    weight: 1,
    cents: { monthly: 799, yearly: 4999, lifetime: 8999 },
    stripeEnv: {
      monthly: 'STRIPE_PRICE_MONTHLY_HOOG',
      yearly: 'STRIPE_PRICE_YEARLY_HOOG',
      lifetime: 'STRIPE_PRICE_LIFETIME_HOOG',
    },
    rcOffering: 'prijs_hoog',
    productSuffix: '_hoog',
  },
};

/** Cookie holding a guest's arm, as `<test id>.<arm>`. */
export const PRICE_ARM_COOKIE = 'bq_prijs';
export const PRICE_ARM_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Events that carry the arm, so the beheer page can split them per arm. */
export const PRICE_TEST_EVENTS = new Set<string>([
  'paywall_shown',
  'paywall_dismissed',
  'checkout_started',
  'purchase_completed',
  'trial_started',
  'trial_converted',
]);

const ARM_SET = new Set<string>(PRICE_ARM_IDS);

export function readPriceArm(value: unknown): PriceArmId | null {
  return typeof value === 'string' && ARM_SET.has(value) ? (value as PriceArmId) : null;
}

/** The arm in a `bq_prijs` cookie, or null when it is from another test or malformed. */
export function readPriceArmCookie(value: string | null | undefined): PriceArmId | null {
  if (!value) return null;
  const dot = value.lastIndexOf('.');
  if (dot <= 0) return null;
  if (value.slice(0, dot) !== PRICE_TEST_ID) return null;
  return readPriceArm(value.slice(dot + 1));
}

export function priceArmCookieValue(arm: PriceArmId): string {
  return `${PRICE_TEST_ID}.${arm}`;
}

export interface PriceTestConfig {
  /** The test runs on the website. */
  web: boolean;
  /** The test runs in the app. */
  app: boolean;
  /** A decided test: everybody gets this arm. */
  winner: PriceArmId | null;
  /** Share of new players per arm. */
  weights: Record<PriceArmId, number>;
}

function on(value: string | undefined): boolean {
  return ['on', '1', 'true', 'aan', 'yes'].includes((value || '').trim().toLowerCase());
}

export function readPriceTestConfig(env: Record<string, string | undefined> = process.env): PriceTestConfig {
  const weights = Object.fromEntries(PRICE_ARM_IDS.map((id) => [id, PRICE_ARMS[id].weight])) as Record<PriceArmId, number>;
  const raw = (env.PRICE_TEST_WEIGHTS || '').split(',').map((part) => Number.parseFloat(part.trim()));
  if (raw.length === PRICE_ARM_IDS.length && raw.every((n) => Number.isFinite(n) && n >= 0) && raw.some((n) => n > 0)) {
    PRICE_ARM_IDS.forEach((id, index) => {
      weights[id] = raw[index];
    });
  }

  return {
    web: on(env.PRICE_TEST),
    app: on(env.PRICE_TEST_APP),
    winner: readPriceArm((env.PRICE_TEST_WINNER || '').trim().toLowerCase()),
    weights,
  };
}

export type PriceTestSurface = 'web' | 'app';

/** Whether new players are being split between arms on this surface. */
export function priceTestRunning(config: PriceTestConfig, surface: PriceTestSurface): boolean {
  if (config.winner) return false;
  return surface === 'web' ? config.web : config.app;
}

/**
 * A number in [0, 1) from a string, the same on every server and every run
 * (FNV-1a, 32 bit). Mixed with the test id, so the next test splits people
 * differently from this one.
 */
export function unitHash(input: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) / 0x100000000;
}

/**
 * The arm for a subject (an account id, or a guest's random id). Weighted,
 * deterministic: the same subject always lands in the same arm of this test,
 * which is what lets the app and the website agree before anything is stored.
 * Arms with weight 0 (or not in `allowed`) are never handed out.
 */
export function assignPriceArm(
  subject: string,
  weights: Record<PriceArmId, number>,
  allowed: readonly PriceArmId[] = PRICE_ARM_IDS,
): PriceArmId {
  const pool = allowed.filter((id) => (weights[id] ?? 0) > 0);
  if (pool.length === 0) return CONTROL_ARM;

  const total = pool.reduce((sum, id) => sum + weights[id], 0);
  let point = unitHash(`${PRICE_TEST_ID}:${subject}`) * total;
  for (const id of pool) {
    point -= weights[id];
    if (point < 0) return id;
  }
  return pool[pool.length - 1];
}

/**
 * What a player is actually offered, given the arm they were put in.
 * With the test off nobody sees anything but the control prices - not even
 * players assigned while it was on. A winner overrides every arm.
 */
export function effectivePriceArm(assigned: PriceArmId | null, config: PriceTestConfig, surface: PriceTestSurface): PriceArmId {
  if (config.winner) return config.winner;
  if (!priceTestRunning(config, surface)) return CONTROL_ARM;
  return assigned ?? CONTROL_ARM;
}

/** The arm's list prices as page labels ("€3,99"). */
export function armListPriceLabels(arm: PriceArmId): PremiumPriceLabels {
  const cents = PRICE_ARMS[arm].cents;
  return Object.fromEntries(
    PLAN_IDS.map((plan) => [plan, euroLabel(cents[plan])]),
  ) as PremiumPriceLabels;
}

/** Every env key that may hold a Stripe price of this plan, control first. */
export function stripePriceEnvKeysFor(plan: PremiumPlanId): string[] {
  return PRICE_ARM_IDS.map((id) => PRICE_ARMS[id].stripeEnv[plan]);
}

/** The arm a Stripe price id belongs to, or null when none is configured with it. */
export function armForStripePrice(priceId: string | null | undefined, env: Record<string, string | undefined> = process.env): PriceArmId | null {
  if (!priceId) return null;
  for (const id of PRICE_ARM_IDS) {
    for (const plan of PLAN_IDS) {
      if (env[PRICE_ARMS[id].stripeEnv[plan]] === priceId) return id;
    }
  }
  return null;
}

/**
 * The arm a store product belongs to, from its id suffix
 * (`bijbelquiz_premium_yearly_hoog` -> `hoog`). Today's products, without a
 * suffix, are the control arm. Google Play's `:baseplan` part is ignored.
 */
export function armForStoreProduct(productId: string | null | undefined): PriceArmId {
  const id = (productId || '').toLowerCase().split(':')[0];
  for (const arm of PRICE_ARM_IDS) {
    const suffix = PRICE_ARMS[arm].productSuffix;
    if (suffix && id.endsWith(suffix)) return arm;
  }
  return CONTROL_ARM;
}

/**
 * Whether an arm can be sold on the website: its Stripe price ids are set.
 * The control arm always can (checkout reports its own missing prices). An
 * arm that is not ready is never handed out, so a half-configured test
 * cannot show a price that checkout would then refuse.
 */
export function armReadyOnWeb(arm: PriceArmId, env: Record<string, string | undefined> = process.env): boolean {
  if (arm === CONTROL_ARM) return true;
  return PLAN_IDS.every((plan) => {
    // A plan the control arm does not sell does not have to exist here either.
    const controlSells = Boolean(env[PRICE_ARMS[CONTROL_ARM].stripeEnv[plan]]);
    return !controlSells || Boolean(env[PRICE_ARMS[arm].stripeEnv[plan]]);
  });
}

/** Props added to every price-test event. */
export function priceTestProps(arm: PriceArmId): { priceTest: string; arm: PriceArmId } {
  return { priceTest: PRICE_TEST_ID, arm };
}
