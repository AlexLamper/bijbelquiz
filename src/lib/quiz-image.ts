/**
 * Quiz cover images without cloud storage.
 *
 * Every quiz wears a calm nature photograph out of a curated pool of 48
 * (`public/images/quizzes/nature/<nn>.webp`, 1408px, with a 640px copy in
 * `nature/thumbs/`; built by `scripts/generate-nature-covers.py`). The photo is
 * chosen, never stored: the book of the quiz decides the mood group (law,
 * history, poetry, prophets, gospels, letters, revelation) and a stable hash of
 * the slug picks the photo inside that group. Chapters of one book step
 * through the group one photo at a time, so neighbours differ but stay in
 * genre, and the same quiz gets the same photo on every request and on every
 * client - the mobile API hands out these same URLs.
 *
 * The earlier illustrated covers (`/images/quizzes/<slug>.png`, `img1..12.png`)
 * are legacy: a stale `Quiz.imageUrl` that still points at one is ignored.
 * Only an image somebody chose on purpose - an external URL or a path outside
 * the top level of the quizzes folder - is kept.
 */

import { bookBySlug, type BookGroupId, bookByCode } from './bible-books';
import { NATURE_COVER_COUNT, NATURE_GROUPS, type NatureGroup } from './nature-covers.generated';
import { bookCodeFromSlug } from './quiz-order';

const QUIZ_IMAGE_DIR = '/images/quizzes/';
const NATURE_DIR = `${QUIZ_IMAGE_DIR}nature/`;

/** Where a quiz with no usable image of its own ends up. */
export const DEFAULT_QUIZ_IMAGE = `${NATURE_DIR}01.webp`;

/** `/images/quizzes/<file>`: the illustrated covers and placeholders, all retired. */
const LEGACY_QUIZ_IMAGE = /^\/images\/quizzes\/([^/]+)\.(?:png|jpe?g|webp)$/i;
const NATURE_IMAGE = /^\/images\/quizzes\/nature\/(\d{2,3})\.webp$/i;

const GROUP_OF_BOOK_GROUP: Record<BookGroupId, NatureGroup> = {
  wet: 'law',
  geschiedenis: 'history',
  poezie: 'poetry',
  'grote-profeten': 'prophets',
  'kleine-profeten': 'prophets',
  evangelien: 'gospels',
  handelingen: 'gospels',
  'brieven-paulus': 'letters',
  'algemene-brieven': 'letters',
  openbaring: 'revelation',
};

/** Stable, well-spread non-negative hash (FNV-1a) of a string. */
function hashOf(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * The book a slug belongs to: the series form
 * (`1-samuel-bijbelquiz-deel-3`) first, then the older bare forms
 * (`hooglied-deel-1`, `het-boek-spreuken`, `genesis`).
 */
function bookGroupOfSlug(slug: string, bookCode?: string | null): BookGroupId | null {
  const direct = bookByCode(bookCode) ?? bookByCode(bookCodeFromSlug(slug));
  if (direct) return direct.group;
  const bare = slug
    .replace(/^het-boek-/, '')
    .replace(/-?(?:bijbelquiz-|bible-quiz-|quiz-)?(?:deel|part)-\d+$/, '');
  return bookBySlug(bare)?.group ?? null;
}

/** Number (1-based file number) of the nature photo for a quiz slug. */
export function natureCoverNumber(slug: string, bookCode?: string | null): number {
  const key = slug.trim().toLowerCase() || 'quiz';
  const group = bookGroupOfSlug(key, bookCode);
  if (!group) return (hashOf(key) % NATURE_COVER_COUNT) + 1;

  const pool = NATURE_GROUPS[GROUP_OF_BOOK_GROUP[group]];
  const part = key.match(/^(.*?)-?(?:bijbelquiz-|bible-quiz-|quiz-)?(?:deel|part)-(\d+)$/);
  // Consecutive parts of one series walk through the pool, so two neighbours
  // never share a photo (until the pool wraps).
  const offset = part ? hashOf(part[1]) + Number(part[2]) : hashOf(key);
  return pool[offset % pool.length];
}

function natureUrl(n: number): string {
  return `${NATURE_DIR}${String(n).padStart(2, '0')}.webp`;
}

/** The nature cover for a quiz slug (and optionally its book code). */
export function natureCoverForSlug(slug: string, bookCode?: string | null): string {
  return natureUrl(natureCoverNumber(slug, bookCode));
}

/** The deterministic fallback path for a quiz id. */
export function fallbackQuizImageUrl(id: string): string {
  return natureCoverForSlug(id || 'quiz');
}

/**
 * Returns an image somebody chose on purpose, or null: empty values, the
 * retired illustrated covers and placeholders all count as "none".
 */
function normalize(raw: string): string | null {
  const value = raw.trim();
  if (!value || value.toLowerCase() === 'null' || value.toLowerCase() === 'undefined') {
    return null;
  }

  if (/^https?:\/\//i.test(value)) return value;

  const withSlash = value.startsWith('/') ? value : `/${value.replace(/^public\//, '')}`;
  // A bare filename was always meant for the quizzes folder, i.e. a legacy cover.
  if (!withSlash.slice(1).includes('/')) return null;
  if (LEGACY_QUIZ_IMAGE.test(withSlash)) return null;
  const nature = withSlash.match(NATURE_IMAGE);
  if (nature) {
    const n = Number(nature[1]);
    return n >= 1 && n <= NATURE_COVER_COUNT ? withSlash : null;
  }
  return withSlash;
}

/**
 * Best available cover image for a quiz, guaranteed to resolve to a file that
 * exists. Order: an image chosen on purpose (external URL) -> the nature photo
 * for the quiz slug -> the category image, if it is not a legacy one -> the id
 * derived photo.
 *
 * Takes `unknown` so it can be handed a Mongoose lean document, a plain API
 * shape, or an aggregation row without a cast at every call site.
 */
export function resolveQuizImageUrl(quiz: unknown): string {
  const q = (quiz ?? {}) as {
    _id?: unknown;
    id?: unknown;
    slug?: unknown;
    book?: unknown;
    imageUrl?: unknown;
    image?: unknown;
    categoryImageUrl?: unknown;
  };

  const explicit = normalize(String(q.imageUrl ?? q.image ?? ''));
  if (explicit) return explicit;

  const slug = typeof q.slug === 'string' ? q.slug.trim() : '';
  if (slug) return natureCoverForSlug(slug, typeof q.book === 'string' ? q.book : null);

  const category = normalize(String(q.categoryImageUrl ?? ''));
  if (category) return category;

  return fallbackQuizImageUrl(String(q._id ?? q.id ?? ''));
}

/**
 * Sanitises an image path coming out of the database for a client that cannot
 * resolve a quiz on its own (the season banner, the category list). A retired
 * illustrated cover (`/images/quizzes/<slug>.png`, `img3.png`) is swapped for
 * the nature photo its file name hashes to - for a slug name that is the very
 * photo `resolveQuizImageUrl` gives that quiz. External URLs and paths outside
 * the top level of the quizzes folder pass through.
 */
export function normalizeQuizImagePath(value?: string): string {
  const image = value?.trim();
  if (!image) return DEFAULT_QUIZ_IMAGE;

  const lower = image.toLowerCase();
  if (lower.startsWith('http://') || lower.startsWith('https://')) return image;

  const legacy = lower.match(LEGACY_QUIZ_IMAGE);
  if (legacy) return natureCoverForSlug(legacy[1]);

  const nature = lower.match(NATURE_IMAGE);
  if (nature) {
    const n = Number(nature[1]);
    return n >= 1 && n <= NATURE_COVER_COUNT ? lower : DEFAULT_QUIZ_IMAGE;
  }
  return image;
}

/**
 * Small WebP version of a cover, for lists (640px instead of 1408px). Only the
 * nature pool has them; anything else (an external URL, a custom path) gets
 * null, so the client keeps using the original.
 */
export function quizThumbnailUrl(imageUrl: string | null | undefined): string | null {
  const match = String(imageUrl ?? '').match(NATURE_IMAGE);
  return match ? `${NATURE_DIR}thumbs/${match[1]}.webp` : null;
}
