'use client';

import * as React from 'react';

import { PRICE_ARM_COOKIE, PRICE_ARM_COOKIE_MAX_AGE, priceArmCookieValue, type PriceArmId } from '@/lib/price-test';

/**
 * Remembers a guest's price-test arm in a cookie, so the next visit (and the
 * checkout after signing up) shows the same price. A server component cannot
 * set a cookie itself, hence this one-line effect. Renders nothing.
 */
export function PriceArmCookie({ arm }: { arm: PriceArmId | null }) {
  React.useEffect(() => {
    if (!arm) return;
    try {
      const secure = window.location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `${PRICE_ARM_COOKIE}=${priceArmCookieValue(arm)}; Path=/; Max-Age=${PRICE_ARM_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
    } catch {
      // Cookies off: the guest is assigned again next time, nothing breaks.
    }
  }, [arm]);
  return null;
}
