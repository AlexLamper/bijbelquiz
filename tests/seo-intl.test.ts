import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pageAlternates, quizAlternates } from '../src/config/routes';
import robots from '../src/app/robots';
import { getStaticSitemapEntries } from '../src/lib/sitemap';

function withEnv(env: Record<string, string | undefined>, fn: () => void) {
  const old: Record<string, string | undefined> = {};
  for (const k of Object.keys(env)) {
    old[k] = process.env[k];
    if (env[k] === undefined) delete process.env[k];
    else process.env[k] = env[k];
  }
  try {
    fn();
  } finally {
    for (const k of Object.keys(old)) {
      if (old[k] === undefined) delete process.env[k];
      else process.env[k] = old[k];
    }
  }
}

const NL = { SITE: undefined, NEXT_PUBLIC_SITE: undefined, SITE_LOCALE: undefined, NEXT_PUBLIC_SITE_LOCALE: undefined };

test('NL quiz and page alternates stay a plain canonical', () => {
  withEnv(NL, () => {
    assert.deepEqual(quizAlternates('/bijbelquiz', 'genesis-quiz-part-1'), { canonical: '/bijbelquiz/genesis-quiz-part-1' });
    assert.deepEqual(pageAlternates('/quizzen'), { canonical: '/quizzen' });
  });
});

test('intl quiz hreflang links the same chapter in every live language', () => {
  withEnv({ ...NL, SITE: 'intl', SITE_LOCALE: 'es' }, () => {
    const a = quizAlternates('/bijbelquiz', 'genesis-quiz-part-1');
    assert.equal(a.canonical, '/bible-quiz/genesis-quiz-part-1');
    assert.deepEqual(a.languages, {
      en: 'https://biblequizzes.app/bible-quiz/genesis-bible-quiz-part-1',
      es: 'https://biblequizzes.app/es/bible-quiz/genesis-quiz-part-1',
      'x-default': 'https://biblequizzes.app/bible-quiz/genesis-bible-quiz-part-1',
    });
  });
});

test('intl hreflang leaves out languages that are not live yet', () => {
  withEnv({ ...NL, SITE: 'intl' }, () => {
    const langs = Object.keys(pageAlternates('/quizzen').languages ?? {});
    assert.deepEqual(langs.sort(), ['en', 'es', 'x-default']);
  });
});

test('intl robots lists the sitemap of every live language; noindex blocks all', () => {
  withEnv({ ...NL, SITE: 'intl', SITE_INDEXABLE: 'true' }, () => {
    const r = robots();
    assert.deepEqual(r.sitemap, ['https://biblequizzes.app/sitemap.xml', 'https://biblequizzes.app/es/sitemap.xml']);
  });
  withEnv({ ...NL, SITE: 'intl', SITE_INDEXABLE: 'false' }, () => {
    assert.deepEqual(robots().rules, { userAgent: '*', disallow: '/' });
  });
});

test('Spanish sitemap uses /es URLs even when NEXT_PUBLIC_SITE_URL is the bare origin', () => {
  withEnv({ ...NL, SITE: 'intl', SITE_LOCALE: 'es', NEXT_PUBLIC_SITE_URL: 'https://biblequizzes.app' }, () => {
    const urls = getStaticSitemapEntries().map((e) => e.url);
    assert.ok(urls.every((u) => u.startsWith('https://biblequizzes.app/es/')), urls.join(' '));
    assert.ok(!urls.some((u) => u.endsWith('/bijbelstudie')));
  });
});
