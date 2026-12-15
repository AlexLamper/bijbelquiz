import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appLinkTarget } from '../src/lib/mobile-platform';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36';
const DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120.0 Safari/537.36';
const APPLE = 'https://apps.apple.com/app/id1';
const PLAY = 'https://play.google.com/store/apps/details?id=x';

test('iPhone goes to the App Store', () => {
  assert.equal(appLinkTarget(IPHONE, false, APPLE, PLAY), APPLE);
});
test('Android goes to Google Play', () => {
  assert.equal(appLinkTarget(ANDROID, false, APPLE, PLAY), PLAY);
});
test('Android falls back to / without a Play URL', () => {
  assert.equal(appLinkTarget(ANDROID, false, APPLE, null), '/');
});
test('desktop goes to /', () => {
  assert.equal(appLinkTarget(DESKTOP, false, APPLE, PLAY), '/');
});
test('bots, ?toon=1 and empty UA see the page', () => {
  assert.equal(appLinkTarget('WhatsApp/2.23', false, APPLE, PLAY), null);
  assert.equal(appLinkTarget(IPHONE, true, APPLE, PLAY), null);
  assert.equal(appLinkTarget('', false, APPLE, PLAY), null);
});
