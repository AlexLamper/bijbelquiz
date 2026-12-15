/**
 * Where the mobile apps live, once, for every surface that links to them
 * (store badges, /app redirect). Web -> store only.
 *
 * The App Store link is country neutral so it opens the visitor's own
 * storefront. The Google Play link defaults to the package listing and can be
 * overridden with `NEXT_PUBLIC_GOOGLE_PLAY_URL`; `null` is the kill switch.
 */
export const APP_STORE_URL = 'https://apps.apple.com/app/id6761718680';
export const GOOGLE_PLAY_URL: string | null =
  process.env.NEXT_PUBLIC_GOOGLE_PLAY_URL ||
  'https://play.google.com/store/apps/details?id=com.bijbelquiz.app';
