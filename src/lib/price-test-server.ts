// Server only: reads and writes the account.
import { randomUUID } from 'node:crypto';

import mongoose from 'mongoose';

import { connectDB, User } from '@/database';
import {
  assignPriceArm,
  CONTROL_ARM,
  effectivePriceArm,
  PRICE_ARM_IDS,
  PRICE_TEST_ID,
  priceTestRunning,
  readPriceArm,
  readPriceArmCookie,
  readPriceTestConfig,
  type PriceArmId,
  type PriceTestSurface,
} from './price-test';
import { armSellableOnWeb } from './price-test-stripe';

/**
 * Which price arm a player is in (see `price-test.ts` for the test itself).
 *
 * Order: the arm stored on the account, then the guest cookie, then a fresh
 * assignment. The first arm an account gets is written to it and kept, so the
 * website and the app always agree and a returning player never sees the price
 * jump. The write only lands when the account has no arm for this test yet,
 * which makes two simultaneous first visits harmless.
 */

export interface ResolvedPriceArm {
  /** The arm whose prices this player is shown and charged. */
  arm: PriceArmId;
  /** The arm the player was put in (may differ from `arm` when the test is off). */
  assigned: PriceArmId | null;
  /** Whether the test is splitting players on this surface right now. */
  running: boolean;
  /** Value to store in the guest cookie, when it should be (re)written. */
  cookie: PriceArmId | null;
}

function validObjectId(userId: string | null | undefined): userId is string {
  return Boolean(userId) && mongoose.Types.ObjectId.isValid(userId!);
}

async function storedArm(userId: string): Promise<PriceArmId | null> {
  const user = await User.findById(userId).select('priceTests').lean<{ priceTests?: Record<string, string> | null }>();
  return readPriceArm(user?.priceTests?.[PRICE_TEST_ID]);
}

/** Store the arm unless the account already has one for this test; returns the arm that stands. */
async function storeArm(userId: string, arm: PriceArmId): Promise<PriceArmId> {
  const path = `priceTests.${PRICE_TEST_ID}`;
  await User.updateOne({ _id: userId, [path]: { $exists: false } }, { $set: { [path]: arm } });
  return (await storedArm(userId)) ?? arm;
}

export async function resolvePriceArm(input: {
  userId?: string | null;
  /** Raw `bq_prijs` cookie. */
  cookie?: string | null;
  /**
   * Stable id to assign by when there is no stored arm: the app sends its own
   * install id, so a guest in the app keeps the same arm after signing up.
   */
  subject?: string | null;
  surface?: PriceTestSurface;
  /** False for reads that must not assign anybody (event stamping). */
  assign?: boolean;
}): Promise<ResolvedPriceArm> {
  const surface = input.surface ?? 'web';
  const config = readPriceTestConfig();
  const running = priceTestRunning(config, surface);
  const fromCookie = readPriceArmCookie(input.cookie);
  // On the website only arms whose Stripe prices exist (or could be created)
  // are handed out; only looked up while assigning is possible at all.
  const sellable =
    surface === 'web' && running && input.assign !== false
      ? await Promise.all(PRICE_ARM_IDS.map(async (arm) => [arm, await armSellableOnWeb(arm)] as const))
      : PRICE_ARM_IDS.map((arm) => [arm, true] as const);
  const allowed = sellable.filter(([, ok]) => ok).map(([arm]) => arm);

  let assigned: PriceArmId | null = null;

  try {
    if (validObjectId(input.userId)) {
      await connectDB();
      assigned = await storedArm(input.userId);
      if (!assigned && running && input.assign !== false) {
        const candidate =
          fromCookie && allowed.includes(fromCookie)
            ? fromCookie
            : assignPriceArm(input.subject || input.userId, config.weights, allowed);
        assigned = await storeArm(input.userId, candidate);
      }
    }
  } catch (error) {
    // The price page must not go down with the database; control is a safe answer.
    console.error('[price-test] Could not read or store the arm', error);
  }

  if (!assigned) {
    assigned = fromCookie;
    if (!assigned && running && input.assign !== false) {
      assigned = assignPriceArm(input.subject || randomUUID(), config.weights, allowed);
    }
  }

  let arm = effectivePriceArm(assigned, config, surface);
  // An arm whose Stripe prices were removed since the player got it.
  // An arm whose Stripe prices cannot be read right now: control, never a
  // price that checkout could not charge.
  if (surface === 'web' && arm !== CONTROL_ARM && input.assign !== false && !(await armSellableOnWeb(arm))) arm = CONTROL_ARM;

  return {
    arm,
    assigned,
    running,
    cookie: assigned && assigned !== fromCookie ? assigned : null,
  };
}

/**
 * The arm to attach to a purchase or trial event of this account, or null
 * when the test is not running on that surface (the event then simply has no
 * arm and stays out of the comparison).
 */
export async function priceArmForEvent(userId: string | null | undefined, surface: PriceTestSurface): Promise<PriceArmId | null> {
  const config = readPriceTestConfig();
  if (!priceTestRunning(config, surface) || !validObjectId(userId)) return null;
  try {
    await connectDB();
    return await storedArm(userId);
  } catch {
    return null;
  }
}
