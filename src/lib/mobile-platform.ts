/**
 * Which phone a visitor is on, and where /app should send them.
 *
 * Pure and framework-free so the rules are testable (tests/mobile-platform.test.ts).
 * It runs in the proxy (src/proxy.ts) because /app must answer per device: a
 * statically rendered page would serve one cached answer to everybody.
 *
 * Store URLs come from lib/app-stores.ts. `GOOGLE_PLAY_URL` stays
 * nullable: the null branch is the kill switch - Android then goes to "/"
 * instead of a dead store link.
 */
import { APP_STORE_URL, GOOGLE_PLAY_URL } from './app-stores';

export type MobileOs = 'ios' | 'android' | 'other';

/** Crawlers that fetch a link for a preview card or an index, never a person. */
const LINK_PREVIEW_BOT =
  /facebookexternalhit|Facebot|WhatsApp|Twitterbot|TelegramBot|Slackbot|Discordbot|LinkedInBot|Googlebot|bingbot|Applebot|Pinterestbot|redditbot|SkypeUriPreview|vkShare|Embedly/i;

export function detectMobileOs(userAgent: string): MobileOs {
  const ua = userAgent || '';
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  return 'other';
}

/**
 * Where /app sends this visitor, or null to render the /app page itself
 * (link-preview bots, `?toon=1`, empty user agent). iPhone to the App Store,
 * Android to Google Play, everything else to "/". An iPad in desktop mode
 * reports as a Mac, so it gets "/" too (no touch points server-side).
 */
export function appLinkTarget(
  userAgent: string,
  show = false,
  appStoreUrl: string = APP_STORE_URL,
  playStoreUrl: string | null = GOOGLE_PLAY_URL,
): string | null {
  if (show || !userAgent || LINK_PREVIEW_BOT.test(userAgent)) return null;
  const os = detectMobileOs(userAgent);
  if (os === 'ios') return appStoreUrl;
  if (os === 'android' && playStoreUrl) return playStoreUrl;
  return '/';
}
