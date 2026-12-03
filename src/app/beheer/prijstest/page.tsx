import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';

import { AdminPageHeader } from '@/components/bq/AdminShell';
import {
  EmptyRow,
  Grid,
  Mono,
  Note,
  Panel,
  SectionHeading,
  StatCard,
  Tag,
  TableCard,
  Td,
  Th,
  formatDate,
  formatNumber,
  formatPct,
} from '@/components/web2/beheer-2/parts';
import { getPriceTestReport, type PriceArmRow } from '@/lib/analytics/price-test-report';
import { authOptions } from '@/lib/auth';
import { armSellableOnWeb } from '@/lib/price-test-stripe';
import {
  CONTROL_ARM,
  PRICE_ARM_IDS,
  PRICE_ARMS,
  PRICE_TEST_ID,
  priceTestRunning,
  readPriceTestConfig,
} from '@/lib/price-test';

export const metadata: Metadata = {
  title: 'Prijstest - BijbelQuiz beheer',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

function euro(cents: number): string {
  return `€${(cents / 100).toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function signed(value: number | null): string {
  if (value === null) return '-';
  return `${value > 0 ? '+' : ''}${value.toLocaleString('nl-NL', { maximumFractionDigits: 1 })}%`;
}

/**
 * The price test (src/lib/price-test.ts), per arm. The question it answers:
 * which price earns the most per person who sees the paywall - not which
 * converts best, because the cheapest arm nearly always does.
 */
export default async function PriceTestPage() {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== 'admin') redirect('/');

  const config = readPriceTestConfig();
  const [report, ready] = await Promise.all([
    getPriceTestReport(),
    Promise.all(PRICE_ARM_IDS.map(async (id) => [id, await armSellableOnWeb(id)] as const)).then((rows) => new Map(rows)),
  ]);
  const webRows = report.rows.filter((row) => row.platform === 'web');
  const appRows = report.rows.filter((row) => row.platform === 'app');
  const hasApp = appRows.some((row) => row.visitors > 0);

  const leader = [...webRows].sort((a, b) => b.yearValuePerVisitorCents - a.yearValuePerVisitorCents)[0];
  const totalVisitors = webRows.reduce((sum, row) => sum + row.visitors, 0);

  const status = config.winner
    ? `Afgerond: iedereen krijgt ${PRICE_ARMS[config.winner].label}`
    : priceTestRunning(config, 'web')
      ? `Loopt op de website${config.app ? ' en in de app' : ''}`
      : 'Uit: iedereen krijgt de huidige prijs';

  return (
    <>
      <AdminPageHeader
        title="Prijstest"
        description={`Test ${PRICE_TEST_ID}. Elke nieuwe bezoeker van een paywall komt willekeurig in een groep en houdt die prijs, op de website en in de app. Beslis op jaarwaarde per bezoeker: wat een gemiddelde paywallbezoeker in die groep oplevert, met elke aankoop of proefperiode gerekend als een jaar van dat plan. Test- en reviewaccounts tellen niet mee.`}
      />

      <Grid cols={4}>
        <StatCard label="Status" value={config.winner ? 'Klaar' : priceTestRunning(config, 'web') ? 'Aan' : 'Uit'} meta={status} />
        <StatCard
          label="Bezoekers in de test"
          value={formatNumber(totalVisitors)}
          meta={report.since ? `sinds ${formatDate(report.since)}, website` : 'nog niemand'}
        />
        <StatCard
          label="Beste jaarwaarde nu"
          value={leader && leader.visitors > 0 ? euro(leader.yearValuePerVisitorCents) : '-'}
          meta={leader && leader.visitors > 0 ? `per bezoeker, ${leader.label}` : 'nog geen data'}
          tone={leader && leader.visitors > 0 && leader.arm !== CONTROL_ARM ? 'positive' : 'neutral'}
        />
        <StatCard
          label="Genoeg data?"
          value={report.enoughData ? 'Ja' : 'Nog niet'}
          meta={
            report.enoughData
              ? 'elke groep heeft genoeg bezoekers'
              : `ongeveer ${formatNumber(report.neededPerArm)} bezoekers per groep nodig om 30% verschil te zien`
          }
          tone={report.enoughData ? 'positive' : 'warning'}
        />
      </Grid>

      <ArmTable title="Website" rows={webRows} />
      {(hasApp || config.app) && <ArmTable title="App (iOS en Android)" rows={appRows} />}

      <div className="flex min-w-0 flex-col gap-4">
        <SectionHeading title="Groepen en instellingen" intro="Prijzen per groep. De Stripe-prijzen van een testgroep maakt de site zelf aan (vaste lookup key); een groep waarvan de prijs niet te lezen is, krijgt niemand toegewezen." />
        <TableCard
          caption="Groepen"
          minWidth={640}
          stack
          head={
            <>
              <Th>Groep</Th>
              <Th align="right">Maand</Th>
              <Th align="right">Jaar</Th>
              <Th align="right">Levenslang</Th>
              <Th align="right">Aandeel</Th>
              <Th>Website</Th>
              <Th>App-offering</Th>
            </>
          }
        >
          {PRICE_ARM_IDS.map((id) => {
            const arm = PRICE_ARMS[id];
            const total = PRICE_ARM_IDS.reduce((sum, other) => sum + config.weights[other], 0);
            return (
              <tr key={id}>
                <Td tone="strong">{arm.label}</Td>
                <Td align="right" numeric label="Maand">
                  {euro(arm.cents.monthly)}
                </Td>
                <Td align="right" numeric label="Jaar">
                  {euro(arm.cents.yearly)}
                </Td>
                <Td align="right" numeric label="Levenslang">
                  {euro(arm.cents.lifetime)}
                </Td>
                <Td align="right" numeric label="Aandeel">
                  {total > 0 ? `${Math.round((config.weights[id] / total) * 100)}%` : '-'}
                </Td>
                <Td label="Website">{ready.get(id) ? <Tag tone="positive">Klaar</Tag> : <Tag tone="warning">Stripe-prijs niet bereikbaar</Tag>}</Td>
                <Td label="App-offering">
                  <Mono>{arm.rcOffering}</Mono>
                </Td>
              </tr>
            );
          })}
        </TableCard>
        <Panel>
          <Note>
            Aanzetten: <Mono>PRICE_TEST=on</Mono> (website) en <Mono>PRICE_TEST_APP=on</Mono> (app, pas als de offerings in
            RevenueCat staan). Verdeling: <Mono>PRICE_TEST_WEIGHTS=1,1,1</Mono>. Afronden: <Mono>PRICE_TEST_WINNER=laag</Mono>{' '}
            (of controle/hoog) - dan krijgt iedereen die prijs, en bestaande abonnees houden de prijs waarmee ze begonnen. Zie
            docs/setup/prijstest.md.
          </Note>
        </Panel>
      </div>
    </>
  );
}

function ArmTable({ title, rows }: { title: string; rows: PriceArmRow[] }) {
  const any = rows.some((row) => row.visitors > 0);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <SectionHeading
        title={title}
        intro="Bezoekers en kopers zijn personen, geen weergaven. 'Kans beter' is de kans dat de conversie van die groep echt hoger is dan die van controle; pas vanaf 95% (of onder 5%) is het verschil overtuigend."
      />
      <TableCard
        caption={`Prijstest ${title}`}
        minWidth={900}
        stack
        head={
          <>
            <Th>Groep</Th>
            <Th align="right">Bezoekers</Th>
            <Th align="right">Naar betalen</Th>
            <Th align="right">Kopers</Th>
            <Th align="right">Proef</Th>
            <Th align="right">Conversie</Th>
            <Th align="right">Kans beter</Th>
            <Th align="right">Omzet</Th>
            <Th align="right">Jaarwaarde / bezoeker</Th>
            <Th align="right">vs controle</Th>
          </>
        }
        footer={
          <p className="m-0 text-sm font-semibold leading-[22px] text-ink-muted">
            Plannen per groep (maand / jaar / levenslang):{' '}
            {rows.map((row) => `${row.label.split(' ')[0]} ${row.plans.monthly}/${row.plans.yearly}/${row.plans.lifetime}`).join(' · ')}
          </p>
        }
      >
        {!any ? (
          <EmptyRow columns={10}>Nog geen paywallbezoekers in de test.</EmptyRow>
        ) : (
          rows.map((row) => (
            <tr key={`${row.platform}-${row.arm}`}>
              <Td tone="strong">{row.label}</Td>
              <Td align="right" numeric label="Bezoekers">
                {formatNumber(row.visitors)}
              </Td>
              <Td align="right" numeric label="Naar betalen">
                {formatNumber(row.checkouts)}
              </Td>
              <Td align="right" numeric label="Kopers">
                {formatNumber(row.buyers)}
              </Td>
              <Td align="right" numeric label="Proef">
                {formatNumber(row.trials)}
                {row.trials > 0 ? ` (${formatNumber(row.trialsConverted)} betaald)` : ''}
              </Td>
              <Td align="right" numeric tone="strong" label="Conversie">
                {formatPct(row.conversionRate)}
              </Td>
              <Td align="right" numeric label="Kans beter">
                {row.vsControl?.chanceBetter == null ? '-' : `${row.vsControl.chanceBetter.toLocaleString('nl-NL')}%`}
              </Td>
              <Td align="right" numeric label="Omzet">
                {euro(row.revenueCents)}
              </Td>
              <Td align="right" numeric tone="strong" label="Jaarwaarde / bezoeker">
                {euro(row.yearValuePerVisitorCents)}
              </Td>
              <Td align="right" numeric label="vs controle">
                {row.vsControl ? signed(row.vsControl.valueLift) : '-'}
              </Td>
            </tr>
          ))
        )}
      </TableCard>
    </div>
  );
}
