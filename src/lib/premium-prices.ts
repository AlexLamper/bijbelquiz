// Server only: imports the Stripe client with the secret key.
import stripe from '@/lib/stripe';
import { armListPriceLabels, CONTROL_ARM, PRICE_ARMS, type PriceArmId } from '@/lib/price-test';
import { resolveArmPriceId } from '@/lib/price-test-stripe';
import {
  formatStripeAmount,
  pickPriceLabel,
  PREMIUM_PLAN_IDS,
  PREMIUM_PRICE_FALLBACKS,
  PREMIUM_PRICE_LABEL_ENV,
  type PremiumPlanId,
  type PremiumPriceLabels,
} from '@/lib/premium-offer';

/**
 * The prices the web Premium page quotes.
 *
 * Order: an explicit `NEXT_PUBLIC_PREMIUM_*_PRICE_LABEL`, then the amount of
 * the Stripe price checkout will actually charge, then the list price. The
 * Stripe lookup is cached for a while per process and never blocks the page
 * on a Stripe outage: any error simply falls through to the next source.
 */

const CACHE_MS = 10 * 60 * 1000;
const LOOKUP_TIMEOUT_MS = 2500;

const cache = new Map<PriceArmId, { at: number; labels: Partial<Record<PremiumPlanId, string>> }>();

function stripeConfigured(): boolean {
  const key = process.env.STRIPE_SECRET_KEY || '';
  // Secret (sk_) or restricted (rk_) key; the build placeholder does not count.
  const ok = (key.startsWith('sk_') || key.startsWith('rk_')) && !key.includes('dummy');
  if (!ok && key) console.warn(`[premium-prices] STRIPE_SECRET_KEY has an unexpected format (starts with ${key.slice(0, 3)}…)`);
  return ok;
}

async function stripeLabel(plan: PremiumPlanId, arm: PriceArmId): Promise<string | null> {
  const priceId = await resolveArmPriceId(arm, plan);
  if (!priceId) return null;

  const lookup = stripe.prices.retrieve(priceId).then((price) => formatStripeAmount(price.unit_amount, price.currency));
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), LOOKUP_TIMEOUT_MS));

  try {
    return await Promise.race([lookup, timeout]);
  } catch (error) {
    console.warn(`[premium-prices] Could not read Stripe price for ${plan}`, error);
    return null;
  }
}

async function stripeLabels(arm: PriceArmId): Promise<Partial<Record<PremiumPlanId, string>>> {
  if (!stripeConfigured()) return {};
  const cached = cache.get(arm);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.labels;

  const entries = await Promise.all(PREMIUM_PLAN_IDS.map(async (plan) => [plan, await stripeLabel(plan, arm)] as const));
  const labels: Partial<Record<PremiumPlanId, string>> = {};
  for (const [plan, label] of entries) {
    if (label) labels[plan] = label;
  }

  cache.set(arm, { at: Date.now(), labels });
  return labels;
}

/**
 * The prices for a price-test arm (`price-test.ts`). The control arm keeps the
 * order above; another arm reads its own Stripe prices, then its list prices.
 * The `NEXT_PUBLIC_..._PRICE_LABEL` overrides belong to the control prices and
 * would hide the very difference a test arm exists to show, so they are not
 * applied to the other arms.
 */
export async function getPremiumPriceLabels(arm: PriceArmId = CONTROL_ARM): Promise<PremiumPriceLabels> {
  if (arm !== CONTROL_ARM) {
    const fromStripe = await stripeLabels(arm);
    const list = armListPriceLabels(arm);
    return {
      yearly: fromStripe.yearly ?? list.yearly,
      monthly: fromStripe.monthly ?? list.monthly,
      lifetime: fromStripe.lifetime ?? list.lifetime,
    };
  }

  const needsStripe = PREMIUM_PLAN_IDS.some((plan) => !(process.env[PREMIUM_PRICE_LABEL_ENV[plan]] || '').trim());
  const fromStripe = needsStripe ? await stripeLabels(CONTROL_ARM) : {};

  return {
    yearly: pickPriceLabel(process.env[PREMIUM_PRICE_LABEL_ENV.yearly], fromStripe.yearly, PREMIUM_PRICE_FALLBACKS.yearly),
    monthly: pickPriceLabel(process.env[PREMIUM_PRICE_LABEL_ENV.monthly], fromStripe.monthly, PREMIUM_PRICE_FALLBACKS.monthly),
    lifetime: pickPriceLabel(process.env[PREMIUM_PRICE_LABEL_ENV.lifetime], fromStripe.lifetime, PREMIUM_PRICE_FALLBACKS.lifetime),
  };
}

/**
 * Plans the site can sell right now: those with a Stripe price id. When none
 * is configured at all (a fresh or local setup) every plan is shown, so the
 * page still reads as designed; checkout then reports the missing price, and
 * `/beheer/betalingen` flags it.
 */
export function sellablePremiumPlans(): PremiumPlanId[] {
  // A test arm sells what the control arm sells (its prices are resolved, or
  // created, by price-test-stripe.ts; an arm that cannot be is never shown).
  const configured = PREMIUM_PLAN_IDS.filter((plan) => Boolean(process.env[PRICE_ARMS[CONTROL_ARM].stripeEnv[plan]]));
  return configured.length > 0 ? configured : [...PREMIUM_PLAN_IDS];
}
