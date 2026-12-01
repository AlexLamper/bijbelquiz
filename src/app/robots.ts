import { getSiteConfig, INTL_INDEXED_LOCALES, INTL_ORIGIN } from '@/config/site';
import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const site = getSiteConfig();
  if (site.id !== 'nl') {
    if (!site.indexable) {
      return { rules: { userAgent: '*', disallow: '/' } };
    }
    // Crawlers only read robots.txt at the root, so the English build (served
    // on the root) also lists the rules and sitemaps of the other live languages.
    const prefixes = INTL_INDEXED_LOCALES.map((l) => (l === 'en' ? '' : `/${l}`));
    return {
      rules: {
        userAgent: '*',
        allow: '/',
        disallow: prefixes.flatMap((p) => [`${p}/api/`, `${p}/premium/success`]),
      },
      sitemap: prefixes.map((p) => `${INTL_ORIGIN}${p}/sitemap.xml`),
    };
  }

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/premium/success'],
    },
    sitemap: [
      `${getSiteConfig().baseUrl}/sitemap.xml`,
      `${getSiteConfig().baseUrl}/sitemaps/static.xml`,
      `${getSiteConfig().baseUrl}/sitemaps/quizzes.xml`,
    ],
  };
}
