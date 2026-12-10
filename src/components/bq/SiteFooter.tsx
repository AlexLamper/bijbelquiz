import Link from 'next/link';

import { Container } from './Container';
import { Logo } from './Logo';
import { StoreBadges } from './StoreBadges';
import { getSiteConfig, isNlSite } from '@/config/site';
import { t } from '@/i18n';
import { FOOTER_NAV } from './nav';
import { AL_DESIGN_URL, BIJBEL_API_BASE_URL, BIJBEL_STUDIE_BASE_URL } from '@/lib/ecosystem-links';

/**
 * The white footer: logo and tagline with the store badges, three link
 * columns (two columns on phones, the brand block full width) and the
 * copyright line under a hairline. The Dutch site adds the AL Design family
 * block above that line: the sister products are Dutch-only, so the intl
 * build renders exactly what it did before.
 */
export function SiteFooter() {
  const year = new Date().getFullYear();
  const { brand } = getSiteConfig();
  return (
    <footer className="border-t border-line bg-card">
      <Container className="pb-7 pt-12">
        <div className="grid grid-cols-2 gap-8 m:grid-cols-[minmax(0,1.7fr)_repeat(3,minmax(0,1fr))]">
          <div className="col-span-2 flex flex-col gap-3.5 m:col-span-1">
            <Logo className="self-start" />
            <p className="m-0 text-[15px] leading-[22px] font-semibold text-ink-muted">{t('bq.footer.tagline')}</p>
            <StoreBadges className="mt-1" />
          </div>
          {FOOTER_NAV.map((group) => {
            const title = group.titleKey === 'brand' ? brand : t(group.titleKey);
            return (
            <nav key={group.titleKey} aria-label={title} className="flex flex-col gap-3.5">
              <h2 className="m-0 font-sans text-xs font-extrabold uppercase tracking-[0.04em] text-ink-muted">{title}</h2>
              <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="text-[15px] font-semibold text-ink-soft no-underline hover:text-ink">
                      {t(link.labelKey)}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            );
          })}
        </div>
        {isNlSite() && <FamilyBlock />}
        <p className="mt-10 border-t border-line-soft pt-5 text-[13px] font-semibold text-ink-muted">{t('bq.footer.copyright', { year, brand })}</p>
      </Container>
    </footer>
  );
}

/**
 * "Meer van AL Design": the other products of the same publisher, as plain
 * crawlable links (no nofollow) to their canonical URLs. BijbelQuiz itself is
 * not listed - this is its own site.
 */
function FamilyBlock() {
  const products = [
    { name: 'BijbelStudie', href: BIJBEL_STUDIE_BASE_URL, description: t('bq.footer.family.studie') },
    { name: 'BijbelAPI', href: BIJBEL_API_BASE_URL, description: t('bq.footer.family.api') },
  ];
  return (
    <section aria-labelledby="footer-family" className="mt-10">
      <h2 id="footer-family" className="m-0 font-sans text-xs font-extrabold uppercase tracking-[0.04em] text-ink-muted">
        {t('bq.footer.family.title')}
      </h2>
      <ul className="m-0 mt-3.5 grid list-none gap-3 p-0 m:grid-cols-2">
        {products.map((product) => (
          <li key={product.href} className="text-[14px] leading-[20px] font-semibold text-ink-muted">
            <a href={product.href} rel="noopener" className="font-bold text-ink-soft no-underline hover:text-ink">
              {product.name}
            </a>
            {' - '}
            {product.description}
          </li>
        ))}
      </ul>
      <p className="m-0 mt-3.5 text-[14px] font-semibold text-ink-muted">
        {t('bq.footer.family.madeBy')}{' '}
        <a href={AL_DESIGN_URL} rel="noopener" className="font-bold text-ink-soft no-underline hover:text-ink">
          AL Design
        </a>
      </p>
    </section>
  );
}
