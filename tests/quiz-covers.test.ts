import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { QUIZ_COVER_SLUGS, coverForSlug } from '@/lib/quiz-covers.generated';

const root = process.cwd();
const coverDir = path.join(root, 'public/images/quizzes');

/**
 * The drawn PNG covers are legacy (the site now serves the nature photos, see
 * nature-covers.test.ts) but stay on disk until they are removed.
 *
 * The generated slug list is the runtime's only way of knowing which quizzes
 * have artwork, and nothing at runtime can check it - a browser cannot read
 * the folder. So it is checked here instead: a list that names a cover which
 * was never drawn puts a 404 on a quiz grid, silently.
 */

test('every slug in the generated list has a cover on disk', () => {
  const missing = [...QUIZ_COVER_SLUGS].filter(
    (slug) => !fs.existsSync(path.join(coverDir, `${slug}.png`)),
  );
  assert.deepEqual(missing, [], `no PNG for: ${missing.join(', ')}`);
});

// The manifest lives in docs/, which is gitignored: it exists where covers
// are generated, not in a fresh checkout.
const manifestPath = path.join(root, 'docs/quiz-image-prompts/manifest.json');

test('every drawn cover is in the manifest the generator reads', { skip: !fs.existsSync(manifestPath) && 'no local cover manifest' }, () => {
  const manifest = JSON.parse(
    fs.readFileSync(manifestPath, 'utf8'),
  ) as { quizzes: Array<{ slug: string }> };

  const inManifest = new Set(manifest.quizzes.map((q) => q.slug));
  const orphans = [...QUIZ_COVER_SLUGS].filter((slug) => !inManifest.has(slug));
  assert.deepEqual(orphans, [], `not in manifest: ${orphans.join(', ')}`);
});

test('the quizzes added after the last image assignment have their own cover', () => {
  // The forty-two that shared a category picture. Spot-checking the ends of
  // both series is enough to catch a regeneration that dropped them.
  for (const slug of [
    'jesaja-bijbelquiz-deel-3',
    'jesaja-bijbelquiz-deel-40',
    'klaagliederen-bijbelquiz-deel-1',
    'klaagliederen-bijbelquiz-deel-4',
  ]) {
    assert.equal(coverForSlug(slug), `/images/quizzes/${slug}.png`, slug);
  }
});

test('every cover has a thumbnail on disk', () => {
  const missing = [...QUIZ_COVER_SLUGS].filter(
    (slug) => !fs.existsSync(path.join(coverDir, 'thumbs', `${slug}.webp`)),
  );
  assert.deepEqual(
    missing,
    [],
    `run scripts/generate-quiz-thumbnails.py - no thumbnail for: ${missing.join(', ')}`,
  );
});
