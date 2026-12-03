/** Client-safe labels for how an account has Premium (see premium-status.ts). */

export type PremiumKind = 'trial' | 'paid' | 'lifetime' | 'group' | 'manual';

export const PREMIUM_KIND_LABELS: Record<PremiumKind, string> = {
  trial: 'Proefperiode',
  paid: 'Betaald abonnement',
  lifetime: 'Levenslang',
  group: 'Groepslicentie',
  manual: 'Gegeven door beheer',
};

export const PREMIUM_KINDS = Object.keys(PREMIUM_KIND_LABELS) as PremiumKind[];

/**
 * Where Premium was bought (see `PremiumChannel` in premium-status.ts), plus
 * the two cases that are not a purchase channel: `geen` for Premium nobody
 * bought (a group licence, or given by beheer) and `onbekend` for a purchase
 * whose channel we cannot see - a lifetime buyer whose payment row is
 * missing, say, which is worth noticing rather than hiding under "geen".
 */
export type PremiumChannelKey = 'website' | 'app_store' | 'play_store' | 'app' | 'geen' | 'onbekend';

export const PREMIUM_CHANNEL_LABELS: Record<PremiumChannelKey, string> = {
  website: 'Website',
  app_store: 'App Store (iOS)',
  play_store: 'Google Play (Android)',
  app: 'App',
  geen: 'Geen aankoop (groep of beheer)',
  onbekend: 'Onbekend',
};

export const PREMIUM_CHANNEL_KEYS = Object.keys(PREMIUM_CHANNEL_LABELS) as PremiumChannelKey[];

/**
 * The buckets the Premium page filters on: every kind, plus "alles" and the
 * accounts that have no Premium at all.
 */
export type PremiumFilter = PremiumKind | 'all' | 'none';

export const PREMIUM_FILTER_LABELS: Record<PremiumFilter, string> = {
  all: 'Alles',
  paid: 'Abonnement (betaald)',
  trial: 'Proefperiode',
  lifetime: 'Levenslang',
  group: 'Groepslicentie',
  manual: 'Gegeven door beheer',
  none: 'Zonder Premium',
};

/** In the order the page shows them. */
export const PREMIUM_FILTERS: PremiumFilter[] = ['all', 'paid', 'trial', 'lifetime', 'group', 'manual', 'none'];

export function isPremiumFilter(value: unknown): value is PremiumFilter {
  return typeof value === 'string' && (PREMIUM_FILTERS as readonly string[]).includes(value);
}
