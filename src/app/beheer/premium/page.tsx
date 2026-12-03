import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { ChevronLeft, ChevronRight } from 'lucide-react';

import { authOptions } from '@/lib/auth';
import { AdminPageHeader } from '@/components/bq/AdminShell';
import { Button } from '@/components/bq/Button';
import { EmptyRow, TableCard, Tag, Td, Th, formatNumber, formatShare } from '@/components/web2/beheer-2/parts';
import { ArrowLink, formatAdminDate } from '@/components/web2/beheer/ui';
import { PlatformCell, PremiumCell } from '@/components/web2/beheer-users/display';
import { GrantPremiumButton } from '@/components/web2/beheer-users/GrantPremium';
import { PremiumSearch } from '@/components/web2/beheer-premium/PremiumSearch';
import {
  PREMIUM_CHANNEL_KEYS,
  PREMIUM_CHANNEL_LABELS,
  PREMIUM_FILTERS,
  PREMIUM_FILTER_LABELS,
  type PremiumFilter,
} from '@/lib/admin/premium-kind-labels';
import { getPremiumOverview, listPremiumAccounts, readPremiumFilter } from '@/lib/admin/premium-overview';
import { moneyLabel } from '@/lib/admin/premium-status';
import type { AdminUserRow } from '@/lib/admin/users';
import { cn } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Premium - Beheer',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

type SearchParams = Record<string, string | string[] | undefined>;

function hrefWith(params: SearchParams, changes: Record<string, string | null>): string {
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    const v = Array.isArray(value) ? value[0] : value;
    if (v) next.set(key, v);
  }
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  const query = next.toString();
  return query ? `/beheer/premium?${query}` : '/beheer/premium';
}

const PLAN_LABEL: Record<string, string> = { yearly: 'Jaarlijks', monthly: 'Maandelijks', lifetime: 'Levenslang' };

/** "Verlengt 3 mrt", "Opgezegd, stopt 3 mrt", "Geen einddatum". */
function endLabel(row: AdminUserRow): { text: string; warn: boolean } {
  const status = row.premium.status;
  if (!status) return { text: '-', warn: false };
  if (status.kind === 'lifetime') return { text: 'Geen einddatum', warn: false };
  if (!status.endsAt) return { text: status.kind === 'manual' ? 'Geen einddatum' : 'Onbekend', warn: false };
  const date = formatAdminDate(status.endsAt);
  if (status.renews === false) return { text: `Opgezegd, stopt ${date}`, warn: true };
  if (status.kind === 'trial') return { text: `Betaalt vanaf ${date}`, warn: false };
  if (status.renews === true) return { text: `Verlengt ${date}`, warn: false };
  return { text: `Tot ${date}`, warn: false };
}

/** "€ 29,99 (2x)", or why nothing was paid. */
function paidLabel(row: AdminUserRow): { text: string; muted: boolean } {
  const paid = row.premium.paid;
  if (paid.count > 0) {
    const total = paid.totalCents > 0 ? moneyLabel(paid.totalCents, 'eur') : `${paid.count}x`;
    return { text: paid.count > 1 ? `${total} (${paid.count}x)` : total, muted: false };
  }
  const kind = row.premium.status?.kind;
  if (kind === 'trial') return { text: 'Nog niets', muted: true };
  if (kind === 'group') return { text: 'Via de groep', muted: true };
  if (kind === 'manual') return { text: 'Niet betaald', muted: true };
  if (kind) return { text: 'Geen betaling gevonden', muted: true };
  return { text: '-', muted: true };
}

/**
 * `/beheer/premium`: who has Premium right now and how. Opened from the
 * Premium card on the overview.
 *
 * The buckets at the top are the answer to "wie heeft wat": a charged
 * subscription, a free trial that has not paid yet, levenslang, a group
 * licence, Premium given by beheer, and everyone without Premium. Each one
 * filters the table under it; the table says per account through which channel
 * (website, App Store, Google Play), on which plan, how much really came in
 * and when it renews or stops.
 */
export default async function AdminPremiumPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== 'admin') redirect('/');

  const params = await searchParams;
  const filter = readPremiumFilter(params.filter);
  const [overview, result] = await Promise.all([getPremiumOverview(), listPremiumAccounts(filter, params)]);
  const byKind = overview.byKind;
  const share = overview.realAccounts > 0 ? (overview.withPremium / overview.realAccounts) * 100 : 0;

  const counts: Record<PremiumFilter, number> = {
    all: overview.withPremium,
    paid: byKind.paid.total,
    trial: byKind.trial.total,
    lifetime: byKind.lifetime,
    group: byKind.group,
    manual: byKind.manual,
    none: overview.withoutPremium,
  };
  const notes: Record<PremiumFilter, string> = {
    all: `${formatShare(share)} van de ${formatNumber(overview.realAccounts)} accounts`,
    paid: [
      `${byKind.paid.yearly} jaarlijks`,
      `${byKind.paid.monthly} maandelijks`,
      byKind.paid.other ? `${byKind.paid.other} onbekend plan` : null,
      byKind.paid.cancelled ? `${byKind.paid.cancelled} opgezegd` : null,
    ]
      .filter(Boolean)
      .join(' · '),
    trial:
      byKind.trial.total === 0
        ? 'nog niets betaald'
        : `nog niets betaald · ${byKind.trial.renews} gaat betalen${byKind.trial.cancelled ? `, ${byKind.trial.cancelled} opgezegd` : ''}`,
    lifetime: 'eenmalig gekocht, geen einddatum',
    group: 'betalen zelf niets',
    manual: 'er is niet voor betaald',
    none: 'gratis account, nu geen abonnement',
  };

  const from = result.total === 0 ? 0 : (result.page - 1) * result.pageSize + 1;
  const to = Math.min(result.total, result.page * result.pageSize);
  const channelRows = PREMIUM_CHANNEL_KEYS.filter((key) => byKind.byChannel[key].total > 0);

  return (
    <>
      <AdminPageHeader
        title="Premium"
        description="Wie heeft nu Premium, hoe hebben ze het, en is er voor betaald? Kies hieronder een groep om precies die accounts te zien."
        actions={<Button href="/beheer/betalingen" variant="secondary" size="md">Betalingen</Button>}
      />

      <p className="m-0 text-[13px] font-semibold leading-[18px] text-ink-muted">
        {formatNumber(overview.paying)} {overview.paying === 1 ? 'account heeft' : 'accounts hebben'} echt betaald (abonnement of
        levenslang) · {formatNumber(overview.subscriptions)} {overview.subscriptions === 1 ? 'abonnement loopt' : 'abonnementen lopen'} nu,
        proefperiodes meegerekend
        {overview.internalExcluded > 0 && ` · ${overview.internalExcluded} testaccounts niet meegeteld`}
      </p>

      {/* The buckets. Each one is the filter for the table below. */}
      <div className="grid grid-cols-2 gap-3 m:grid-cols-4 min-[1101px]:grid-cols-7">
        {PREMIUM_FILTERS.map((key) => {
          const active = filter === key;
          return (
            <Link
              key={key}
              href={hrefWith(params, { filter: key === 'all' ? null : key, page: null, sort: null, order: null })}
              aria-current={active ? 'true' : undefined}
              className={cn(
                'flex min-w-0 flex-col gap-1 rounded-[12px] border bg-card px-4 py-3 text-ink no-underline transition-colors hover:border-input-line hover:bg-chip/50 hover:text-ink',
                active ? 'border-lapis bg-lapis-tint/40' : 'border-line',
              )}
            >
              <span className="text-[13px] font-bold leading-[18px] text-ink-muted">{PREMIUM_FILTER_LABELS[key]}</span>
              <span
                className={cn(
                  'tabular text-[26px] font-extrabold leading-8',
                  key === 'paid' ? 'text-green-text' : key === 'trial' ? 'text-lapis' : key === 'none' ? 'text-ink-soft' : 'text-ink',
                )}
              >
                {formatNumber(counts[key])}
              </span>
              <span className="text-xs font-semibold leading-4 text-ink-muted">{notes[key]}</span>
            </Link>
          );
        })}
      </div>

      <TableCard
        title="Waar is Premium gekocht?"
        description="Het kanaal van de aankoop: de website rekent via Stripe af, de app via de App Store of Google Play. Een groepslicentie en Premium van beheer hebben geen aankoop."
        caption="Premium per aankoopkanaal"
        minWidth={520}
        head={
          <>
            <Th>Gekocht via</Th>
            <Th align="right">Accounts</Th>
            <Th align="right">Echt betaald</Th>
            <Th align="right">Deel van Premium</Th>
          </>
        }
      >
        {channelRows.length === 0 ? (
          <EmptyRow columns={4}>Nog geen Premium-accounts.</EmptyRow>
        ) : (
          <>
            {channelRows.map((key) => (
              <tr key={key}>
                <Td tone="strong">{PREMIUM_CHANNEL_LABELS[key]}</Td>
                <Td align="right" numeric>{formatNumber(byKind.byChannel[key].total)}</Td>
                <Td align="right" numeric>{formatNumber(byKind.byChannel[key].paying)}</Td>
                <Td align="right" numeric>
                  {byKind.total > 0 ? formatShare((byKind.byChannel[key].total / byKind.total) * 100) : '-'}
                </Td>
              </tr>
            ))}
            <tr className="[&>td]:border-t-line">
              <Td tone="strong">Totaal</Td>
              <Td align="right" numeric tone="strong">{formatNumber(byKind.total)}</Td>
              <Td align="right" numeric tone="strong">{formatNumber(overview.paying)}</Td>
              <Td align="right" numeric tone="strong">{byKind.total > 0 ? '100%' : '-'}</Td>
            </tr>
          </>
        )}
      </TableCard>

      <TableCard
        title={`${PREMIUM_FILTER_LABELS[filter]} - ${formatNumber(result.total)} ${result.total === 1 ? 'account' : 'accounts'}`}
        description={
          filter === 'none'
            ? 'Accounts zonder Premium: nu geen abonnement, geen levenslang en geen licentie. Hier kun je iemand ook gratis Premium geven.'
            : 'Per account: hoe ze Premium hebben, via welk kanaal, op welk plan, wat er echt binnenkwam en wanneer het verlengt of stopt. Een proefperiode heeft nog niets betaald; "opgezegd" betekent dat het aan het eind van de periode stopt.'
        }
        action={<ArrowLink href="/beheer/gebruikers">Alle gebruikers</ArrowLink>}
        toolbar={
          <Suspense fallback={<div className="h-9" aria-hidden="true" />}>
            <PremiumSearch />
          </Suspense>
        }
        caption={PREMIUM_FILTER_LABELS[filter]}
        minWidth={1060}
        stack
        head={
          <>
            <Th>Gebruiker</Th>
            <Th>Soort</Th>
            <Th>Via</Th>
            <Th>Plan</Th>
            <Th align="right">Betaald</Th>
            <Th>Loopt</Th>
            <Th>Aangemeld</Th>
            <Th>
              <span className="sr-only">Acties</span>
            </Th>
          </>
        }
        footer={
          result.total > result.pageSize ? (
            <nav aria-label="Pagina's" className="flex flex-wrap items-center justify-between gap-3">
              <span className="tabular text-sm font-bold text-ink-muted">
                {formatNumber(from)}-{formatNumber(to)} van {formatNumber(result.total)}
              </span>
              <span className="flex gap-2">
                <Button
                  href={hrefWith(params, { page: String(result.page - 1) })}
                  variant="secondary"
                  size="sm"
                  aria-disabled={result.page <= 1}
                  className={cn(result.page <= 1 && 'pointer-events-none opacity-50')}
                >
                  <ChevronLeft className="size-4" strokeWidth={2.6} aria-hidden="true" />
                  Vorige
                </Button>
                <Button
                  href={hrefWith(params, { page: String(result.page + 1) })}
                  variant="secondary"
                  size="sm"
                  aria-disabled={result.page >= result.pages}
                  className={cn(result.page >= result.pages && 'pointer-events-none opacity-50')}
                >
                  Volgende
                  <ChevronRight className="size-4" strokeWidth={2.6} aria-hidden="true" />
                </Button>
              </span>
            </nav>
          ) : undefined
        }
      >
        {result.users.length === 0 ? (
          <EmptyRow columns={8}>Niemand gevonden in deze groep.</EmptyRow>
        ) : (
          result.users.map((user) => {
            const status = user.premium.status;
            const end = endLabel(user);
            const paid = paidLabel(user);
            return (
              <tr key={user.id}>
                <Td valign="middle" style={{ minWidth: 230 }}>
                  <span className="flex min-w-0 flex-col">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <Link href={`/beheer/gebruikers/${user.id}`} className="font-extrabold text-ink no-underline hover:text-lapis">
                        {user.name}
                      </Link>
                      {user.isInternal && <Tag>Testaccount</Tag>}
                    </span>
                    <span className="truncate text-[13px] font-semibold text-ink-muted [overflow-wrap:anywhere]">{user.email}</span>
                  </span>
                </Td>
                <Td valign="middle" label="Soort">
                  {/* The one-sentence explanation from `premiumStatus` as the
                      hover title: the pill stays short, the detail is there. */}
                  <span title={status?.summary ?? undefined}>
                    <PremiumCell premium={user.premium} compact />
                  </span>
                </Td>
                <Td valign="middle" label="Via">
                  {status?.channel ? PREMIUM_CHANNEL_LABELS[status.channel] : <span className="text-ink-muted">-</span>}
                </Td>
                <Td valign="middle" label="Plan">
                  {status?.plan ? PLAN_LABEL[status.plan] : <span className="text-ink-muted">-</span>}
                </Td>
                <Td valign="middle" align="right" numeric tone={paid.muted ? undefined : 'strong'} label="Betaald">
                  <span className={paid.muted ? 'text-ink-muted' : undefined}>{paid.text}</span>
                </Td>
                <Td valign="middle" label="Loopt">
                  <span className={cn('whitespace-nowrap text-[13px] font-semibold', end.warn ? 'text-coral-text' : 'text-ink-soft')}>
                    {end.text}
                  </span>
                </Td>
                <Td valign="middle" label="Aangemeld">
                  <PlatformCell platform={user.signupPlatform} derived={user.signupPlatformDerived} />
                </Td>
                <Td valign="middle" align="right">
                  <span className="flex justify-end gap-2">
                    <GrantPremiumButton
                      userId={user.id}
                      userName={user.name}
                      hasGrant={user.premium.sources.includes('manual')}
                      variant="secondary"
                      iconOnly
                    />
                    <Button href={`/beheer/gebruikers/${user.id}`} variant="secondary" size="sm" aria-label={`Bekijken: ${user.name}`}>
                      Bekijken
                    </Button>
                  </span>
                </Td>
              </tr>
            );
          })
        )}
      </TableCard>
    </>
  );
}
