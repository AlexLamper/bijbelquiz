// Server only: talks to Stripe with the secret key.
import type Stripe from 'stripe';

import stripe from '@/lib/stripe';
import { CONTROL_ARM, PRICE_ARMS, type PriceArmId } from './price-test';
import type { PremiumPlanId } from './premium-offer';

/**
 * The Stripe price of a price-test arm's plan.
 *
 * Order: the environment variable (`STRIPE_PRICE_MONTHLY_LAAG`, ...), then the
 * price with this arm's `lookup_key` in Stripe, then - for a test arm only -
 * create it: same product, same recurrence as today's price for that plan, the
 * arm's amount, the lookup key. So switching the test on needs nothing in the
 * Stripe dashboard; `scripts/setup-stripe-products.mts` creates the very same
 * prices (same lookup keys) for whoever prefers to do it up front.
 *
 * Creating twice is harmless: a lookup key is unique, so a second simultaneous
 * create is refused and the price is read back instead. Answers are cached per
 * process. Null when Stripe is not configured or cannot be reached; callers
 * then treat the arm as not sellable and show the control prices.
 */

const PLAN_LOOKUP_KEYS: Record<PremiumPlanId, string> = {
  monthly: 'bijbelquiz_premium_monthly',
  yearly: 'bijbelquiz_premium_yearly',
  lifetime: 'bijbelquiz_premium_lifetime',
};

export function armLookupKey(arm: PriceArmId, plan: PremiumPlanId): string {
  return `${PLAN_LOOKUP_KEYS[plan]}_${arm}`;
}

const TIMEOUT_MS = 4000;
const FAILURE_RETRY_MS = 60 * 1000;

const resolved = new Map<string, string>();
const pending = new Map<string, Promise<string | null>>();
const failedAt = new Map<string, number>();

function stripeConfigured(): boolean {
  const key = process.env.STRIPE_SECRET_KEY || '';
  return key.startsWith('sk_') && !key.includes('dummy');
}

function withTimeout<T>(promise: Promise<T>): Promise<T | null> {
  return Promise.race([promise, new Promise<null>((resolve) => setTimeout(() => resolve(null), TIMEOUT_MS))]);
}

async function findOrCreate(arm: PriceArmId, plan: PremiumPlanId): Promise<string | null> {
  const lookupKey = armLookupKey(arm, plan);
  const found = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
  if (found.data[0]) return found.data[0].id;

  const controlId = process.env[PRICE_ARMS[CONTROL_ARM].stripeEnv[plan]];
  if (!controlId) return null;
  const control = await stripe.prices.retrieve(controlId);
  const product = typeof control.product === 'string' ? control.product : control.product.id;

  const params: Stripe.PriceCreateParams = {
    product,
    currency: control.currency,
    unit_amount: PRICE_ARMS[arm].cents[plan],
    lookup_key: lookupKey,
    nickname: `Prijstest ${arm} - ${plan}`,
    metadata: { app: 'bijbelquiz', plan, bijbelquiz_plan: plan, bijbelquiz_price_arm: arm },
    ...(control.recurring ? { recurring: { interval: control.recurring.interval, interval_count: control.recurring.interval_count } } : {}),
  };

  try {
    const created = await stripe.prices.create(params);
    console.log(`[price-test] Created Stripe price ${created.id} for ${arm}/${plan}`);
    return created.id;
  } catch (error) {
    // Lost a race with another instance: the price exists now.
    const again = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
    if (again.data[0]) return again.data[0].id;
    throw error;
  }
}

export async function resolveArmPriceId(arm: PriceArmId, plan: PremiumPlanId): Promise<string | null> {
  const fromEnv = process.env[PRICE_ARMS[arm].stripeEnv[plan]];
  if (fromEnv) return fromEnv;
  if (arm === CONTROL_ARM || !stripeConfigured()) return null;

  const key = `${arm}:${plan}`;
  const cached = resolved.get(key);
  if (cached) return cached;
  if (Date.now() - (failedAt.get(key) ?? 0) < FAILURE_RETRY_MS) return null;

  let inFlight = pending.get(key);
  if (!inFlight) {
    inFlight = findOrCreate(arm, plan)
      .catch((error) => {
        console.error(`[price-test] Could not resolve the Stripe price for ${arm}/${plan}`, error);
        return null;
      })
      .then((id) => {
        if (id) resolved.set(key, id);
        else failedAt.set(key, Date.now());
        return id;
      })
      .finally(() => pending.delete(key));
    pending.set(key, inFlight);
  }
  return withTimeout(inFlight);
}

/**
 * Whether an arm can be sold on the website right now: every plan the control
 * arm sells has a price for it. The control arm always can.
 */
export async function armSellableOnWeb(arm: PriceArmId): Promise<boolean> {
  if (arm === CONTROL_ARM) return true;
  const plans = (['yearly', 'monthly', 'lifetime'] as const).filter((plan) => Boolean(process.env[PRICE_ARMS[CONTROL_ARM].stripeEnv[plan]]));
  const ids = await Promise.all(plans.map((plan) => resolveArmPriceId(arm, plan)));
  return ids.every(Boolean);
}
