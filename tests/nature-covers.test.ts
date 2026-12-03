import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { QUIZ_COVER_SLUGS } from '@/lib/quiz-covers.generated';
import { NATURE_COVER_COUNT, NATURE_GROUPS } from '@/lib/nature-covers.generated';
import {
  natureCoverForSlug,
  normalizeQuizImagePath,
  quizThumbnailUrl,
  resolveQuizImageUrl,
} from '@/lib/quiz-image';

const natureDir = path.join(process.cwd(), 'public/images/quizzes/nature');

test('every nature cover and its thumbnail exist on disk', () => {
  for (let n = 1; n <= NATURE_COVER_COUNT; n += 1) {
    const name = `${String(n).padStart(2, '0')}.webp`;
    assert.ok(fs.existsSync(path.join(natureDir, name)), name);
    assert.ok(fs.existsSync(path.join(natureDir, 'thumbs', name)), `thumbs/${name}`);
  }
});

test('the groups partition the pool', () => {
  const all = Object.values(NATURE_GROUPS).flat().sort((a, b) => a - b);
  assert.deepEqual(all, Array.from({ length: NATURE_COVER_COUNT }, (_, i) => i + 1));
});

test('a slug always gets the same photo, from the group of its book', () => {
  const url = resolveQuizImageUrl({ _id: 'a', slug: 'johannes-bijbelquiz-deel-3' });
  assert.equal(url, resolveQuizImageUrl({ _id: 'b', slug: 'johannes-bijbelquiz-deel-3' }));
  const n = Number(url.match(/(\d{2,3})\.webp$/)?.[1]);
  assert.ok(NATURE_GROUPS.gospels.includes(n), url);
  const psalm = Number(natureCoverForSlug('psalmen-bijbelquiz-deel-7').match(/(\d{2,3})\.webp$/)?.[1]);
  assert.ok(NATURE_GROUPS.poetry.includes(psalm));
});

test('neighbouring chapters of a book get different photos', () => {
  for (let part = 1; part < 40; part += 1) {
    assert.notEqual(
      natureCoverForSlug(`psalmen-bijbelquiz-deel-${part}`),
      natureCoverForSlug(`psalmen-bijbelquiz-deel-${part + 1}`),
    );
  }
});

test('every drawn quiz slug resolves to a nature photo that exists', () => {
  for (const slug of QUIZ_COVER_SLUGS) {
    const url = resolveQuizImageUrl({ _id: 'x', slug });
    assert.match(url, /^\/images\/quizzes\/nature\/\d{2,3}\.webp$/, slug);
    assert.ok(fs.existsSync(path.join(process.cwd(), 'public', url)), url);
  }
});

test('stale illustrated covers and placeholders are ignored, external images kept', () => {
  const slug = 'jesaja-bijbelquiz-deel-12';
  const nature = natureCoverForSlug(slug);
  for (const imageUrl of ['/images/quizzes/jesaja-bijbelquiz-deel-12.png', '/images/quizzes/img4.png', 'img4.png']) {
    assert.equal(resolveQuizImageUrl({ _id: 'a', slug, imageUrl }), nature, imageUrl);
  }
  assert.equal(
    resolveQuizImageUrl({ _id: 'a', slug, imageUrl: 'https://example.com/eigen-cover.png' }),
    'https://example.com/eigen-cover.png',
  );
  assert.equal(
    resolveQuizImageUrl({ _id: 'a', slug: 'bestaat-niet', categoryImageUrl: '/images/quizzes/img2.png' }).startsWith(
      '/images/quizzes/nature/',
    ),
    true,
  );
});

test('legacy paths are mapped for clients that cannot resolve a quiz', () => {
  assert.equal(
    normalizeQuizImagePath('/images/quizzes/jesaja-bijbelquiz-deel-3.png'),
    natureCoverForSlug('jesaja-bijbelquiz-deel-3'),
  );
  assert.match(normalizeQuizImagePath('/images/quizzes/img9.png'), /^\/images\/quizzes\/nature\/\d{2,3}\.webp$/);
  assert.match(normalizeQuizImagePath(''), /^\/images\/quizzes\/nature\/\d{2,3}\.webp$/);
  assert.equal(normalizeQuizImagePath('https://example.com/a.png'), 'https://example.com/a.png');
});

test('thumbnails exist for the nature pool only', () => {
  assert.equal(quizThumbnailUrl('/images/quizzes/nature/07.webp'), '/images/quizzes/nature/thumbs/07.webp');
  assert.equal(quizThumbnailUrl('/images/quizzes/jesaja-bijbelquiz-deel-3.png'), null);
  assert.equal(quizThumbnailUrl('https://example.com/cover.png'), null);
  assert.equal(quizThumbnailUrl(''), null);
});
