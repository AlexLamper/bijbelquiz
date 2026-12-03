'use client';

import * as React from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { SearchInput, Select } from '@/components/bq/Field';

/**
 * Search and the test-account switch on `/beheer/premium`. The bucket itself
 * (abonnement, proefperiode, levenslang, ...) is picked with the chips above,
 * which are plain links, so the whole page state lives in the URL and can be
 * shared or bookmarked.
 */
export function PremiumSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = React.useState(params.get('q') ?? '');
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const apply = React.useCallback(
    (changes: Record<string, string | null>) => {
      const next = new URLSearchParams(params.toString());
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      next.delete('page');
      const query = next.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  React.useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        apply({ q: q.trim() || null });
      }}
      className="grid grid-cols-1 gap-2.5 m:grid-cols-[minmax(0,1fr)_210px] m:items-center"
    >
      <SearchInput
        size="sm"
        aria-label="Zoek op naam of e-mail"
        placeholder="Zoek op naam of e-mail"
        value={q}
        onChange={(event) => {
          const value = event.target.value;
          setQ(value);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => apply({ q: value.trim() || null }), 400);
        }}
      />
      <Select
        size="sm"
        aria-label="Testaccounts"
        value={params.get('test') ?? ''}
        onChange={(event) => apply({ test: event.target.value || null })}
      >
        <option value="">Met testaccounts</option>
        <option value="exclude">Zonder testaccounts</option>
        <option value="only">Alleen testaccounts</option>
      </Select>
    </form>
  );
}
