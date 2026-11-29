import assert from 'node:assert/strict';
import test from 'node:test';

import { chanceBetter, visitorsNeeded, yearValueOf } from '@/lib/analytics/price-test-report';
import {
  armForStoreProduct,
  armForStripePrice,
  armListPriceLabels,
  armReadyOnWeb,
  assignPriceArm,
  effectivePriceArm,
  PRICE_ARM_IDS,
  PRICE_ARMS,
  PRICE_TEST_ID,
  priceArmCookieValue,
  priceTestRunning,
  readPriceArmCookie,
  readPriceTestConfig,
} from '@/lib/price-test';
import { buildCheckoutSessionParams } from '@/lib/stripe-checkout';
import { planForStripePrice } from '@/lib/stripe-plans';

const EVEN = { controle: 1, laag: 1, hoog: 1 };

test('assignment is deterministic per subject', () => {
  for (const subject of ['a', 'user-1', '64b7f0c2a1b2c3d4e5f60718']) {
    assert.equal(assignPriceArm(subject, EVEN), assignPriceArm(subject, EVEN));
  }
});

test('assignment splits roughly by weight', () => {
  const counts = { controle: 0, laag: 0, hoog: 0 };
  for (let index = 0; index < 30000; index += 1) counts[assignPriceArm(`s${index}`, EVEN)] += 1;
  for (const id of PRICE_ARM_IDS) assert.ok(Math.abs(counts[id] - 10000) < 600, `${id}: ${counts[id]}`);

  const skewed = { controle: 0, laag: 0, hoog: 0 };
  for (let index = 0; index < 20000; index += 1) skewed[assignPriceArm(`s${index}`, { controle: 2, laag: 1, hoog: 1 })] += 1;
  assert.ok(Math.abs(skewed.controle - 10000) < 600, `controle: ${skewed.controle}`);
});

test('an arm with weight 0, or not allowed, is never handed out', () => {
  for (let index = 0; index < 2000; index += 1) {
    assert.notEqual(assignPriceArm(`s${index}`, { controle: 1, laag: 0, hoog: 1 }), 'laag');
    assert.equal(assignPriceArm(`s${index}`, EVEN, ['controle']), 'controle');
  }
  assert.equal(assignPriceArm('x', { controle: 0, laag: 0, hoog: 0 }), 'controle');
});

test('config: off by default, winner ends the test, weights parse', () => {
  const off = readPriceTestConfig({});
  assert.equal(off.web, false);
  assert.equal(priceTestRunning(off, 'web'), false);
  assert.equal(effectivePriceArm('laag', off, 'web'), 'controle');

  const onWeb = readPriceTestConfig({ PRICE_TEST: 'on', PRICE_TEST_WEIGHTS: '2,1,0' });
  assert.equal(priceTestRunning(onWeb, 'web'), true);
  assert.equal(priceTestRunning(onWeb, 'app'), false);
  assert.deepEqual(onWeb.weights, { controle: 2, laag: 1, hoog: 0 });
  assert.equal(effectivePriceArm('hoog', onWeb, 'web'), 'hoog');
  assert.equal(effectivePriceArm('hoog', onWeb, 'app'), 'controle');

  const decided = readPriceTestConfig({ PRICE_TEST: 'on', PRICE_TEST_WINNER: 'Laag' });
  assert.equal(priceTestRunning(decided, 'web'), false);
  assert.equal(effectivePriceArm('hoog', decided, 'web'), 'laag');
  assert.equal(effectivePriceArm(null, decided, 'app'), 'laag');

  assert.deepEqual(readPriceTestConfig({ PRICE_TEST_WEIGHTS: '1,x' }).weights, EVEN);
});

test('cookie: only an arm of this test is read back', () => {
  assert.equal(readPriceArmCookie(priceArmCookieValue('hoog')), 'hoog');
  assert.equal(readPriceArmCookie(`${PRICE_TEST_ID}.nope`), null);
  assert.equal(readPriceArmCookie('bq-prijs-0.laag'), null);
  assert.equal(readPriceArmCookie(''), null);
  assert.equal(readPriceArmCookie('laag'), null);
});

test('list prices and labels per arm', () => {
  assert.deepEqual(armListPriceLabels('controle'), { yearly: '€39,99', monthly: '€5,99', lifetime: '€74,99' });
  assert.deepEqual(armListPriceLabels('laag'), { yearly: '€24,99', monthly: '€3,99', lifetime: '€49,99' });
  assert.equal(armListPriceLabels('hoog').monthly, '€7,99');
  // Every arm keeps yearly well under twelve months.
  for (const id of PRICE_ARM_IDS) {
    const cents = PRICE_ARMS[id].cents;
    assert.ok(cents.yearly < cents.monthly * 12 * 0.6, id);
    assert.ok(cents.lifetime > cents.yearly, id);
  }
});

test('an arm is only sold on the web once its Stripe prices are set', () => {
  const control = { STRIPE_PRICE_MONTHLY: 'p_m', STRIPE_PRICE_YEARLY: 'p_y', STRIPE_PRICE_LIFETIME: 'p_l' };
  assert.equal(armReadyOnWeb('controle', {}), true);
  assert.equal(armReadyOnWeb('laag', control), false);
  assert.equal(armReadyOnWeb('laag', { ...control, STRIPE_PRICE_MONTHLY_LAAG: 'x', STRIPE_PRICE_YEARLY_LAAG: 'y' }), false);
  assert.equal(
    armReadyOnWeb('laag', { ...control, STRIPE_PRICE_MONTHLY_LAAG: 'x', STRIPE_PRICE_YEARLY_LAAG: 'y', STRIPE_PRICE_LIFETIME_LAAG: 'z' }),
    true,
  );
  // A plan the control arm does not sell is not required either.
  assert.equal(armReadyOnWeb('hoog', { STRIPE_PRICE_MONTHLY: 'p_m', STRIPE_PRICE_MONTHLY_HOOG: 'h' }), true);
});

test('webhooks recognise the plan and arm of a test price', () => {
  const env = { STRIPE_PRICE_YEARLY: 'price_y', STRIPE_PRICE_YEARLY_LAAG: 'price_y_laag', STRIPE_PRICE_LIFETIME_HOOG: 'price_l_hoog' };
  assert.equal(planForStripePrice({ priceId: 'price_y_laag', interval: 'year' }, env), 'yearly');
  assert.equal(planForStripePrice({ priceId: 'price_l_hoog', interval: null }, env), 'lifetime');
  assert.equal(armForStripePrice('price_y_laag', env), 'laag');
  assert.equal(armForStripePrice('price_y', env), 'controle');
  assert.equal(armForStripePrice('price_other', env), null);
});

test('store products name their arm by suffix', () => {
  assert.equal(armForStoreProduct('bijbelquiz_premium_monthly'), 'controle');
  assert.equal(armForStoreProduct('bijbelquiz_premium_monthly_laag'), 'laag');
  assert.equal(armForStoreProduct('bijbelquiz_premium_yearly_hoog:yearly'), 'hoog');
  assert.equal(armForStoreProduct(null), 'controle');
});

test('checkout carries the arm in every metadata', () => {
  const params = buildCheckoutSessionParams({
    plan: 'lifetime',
    priceId: 'price_l_laag',
    userId: '64b7f0c2a1b2c3d4e5f60718',
    email: 'a@b.nl',
    origin: 'https://www.bijbelquiz.com',
    returnPath: '/quizzen',
    locked: false,
    trialDays: 0,
    priceTest: { id: PRICE_TEST_ID, arm: 'laag' },
  });
  assert.equal(params.metadata?.priceArm, 'laag');
  assert.equal(params.metadata?.priceTest, PRICE_TEST_ID);
  assert.equal(params.payment_intent_data?.metadata?.priceArm, 'laag');

  const sub = buildCheckoutSessionParams({
    plan: 'monthly',
    priceId: 'p',
    userId: 'u',
    email: 'a@b.nl',
    origin: 'https://www.bijbelquiz.com',
    returnPath: '/quizzen',
    locked: false,
    trialDays: 0,
    priceTest: { id: PRICE_TEST_ID, arm: 'hoog' },
  });
  assert.equal(sub.subscription_data?.metadata?.priceArm, 'hoog');
});

test('report maths', () => {
  assert.equal(yearValueOf('laag', 'monthly'), 399 * 12);
  assert.equal(yearValueOf('hoog', 'yearly'), 4999);
  assert.equal(yearValueOf('controle', 'lifetime'), 7499);

  assert.equal(chanceBetter({ conversions: 1, visitors: 5 }, { conversions: 2, visitors: 5 }), null);
  const clear = chanceBetter({ conversions: 10, visitors: 1000 }, { conversions: 40, visitors: 1000 });
  assert.ok(clear !== null && clear > 99, String(clear));
  const same = chanceBetter({ conversions: 30, visitors: 1000 }, { conversions: 30, visitors: 1000 });
  assert.ok(same !== null && Math.abs(same - 50) < 1, String(same));

  const needed = visitorsNeeded(3);
  assert.ok(needed > 3000 && needed < 8000, String(needed));
});
