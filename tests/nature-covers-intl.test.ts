import test from 'node:test';
import assert from 'node:assert/strict';

// The intl site keeps English series slugs for every language ("isaiah-bible-quiz-part-3"
// in English, "isaiah-quiz-part-3" in the other languages). Set before the dynamic imports
// below, because the book table is built when the module loads.
process.env.NEXT_PUBLIC_SITE = 'intl';
process.env.NEXT_PUBLIC_SITE_LOCALE = 'es';

const numberOf = (url: string) => Number(url.match(/(\d{2,3})\.webp$/)?.[1]);

test('intl slugs get a photo from the group of their book', async () => {
  const { natureCoverForSlug } = await import('@/lib/quiz-image');
  const { NATURE_GROUPS } = await import('@/lib/nature-covers.generated');

  const cases: [string, keyof typeof NATURE_GROUPS][] = [
    ['isaiah-bible-quiz-part-3', 'prophets'],
    ['isaiah-quiz-part-3', 'prophets'],
    ['john-quiz-part-6', 'gospels'],
    ['psalms-bible-quiz-part-23', 'poetry'],
    ['song-of-solomon-quiz-part-1', 'poetry'],
    ['1-corinthians-quiz-part-13', 'letters'],
    ['revelation-quiz-part-21', 'revelation'],
    ['genesis-bible-quiz-part-1', 'law'],
  ];
  for (const [slug, group] of cases) {
    assert.ok(NATURE_GROUPS[group].includes(numberOf(natureCoverForSlug(slug))), slug);
  }
});

test('neighbouring intl chapters differ', async () => {
  const { natureCoverForSlug } = await import('@/lib/quiz-image');
  const seen = new Set<string>();
  for (let part = 1; part <= 12; part += 1) seen.add(natureCoverForSlug(`luke-quiz-part-${part}`));
  assert.ok(seen.size >= 10, `only ${seen.size} different photos`);
});
