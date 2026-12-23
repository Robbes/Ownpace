// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE LIMITS, ON THE PAGE BEFORE *START* (2026-12-23).
 *
 * A person learned what this service holds a migration to by meeting it: a
 * file over the limit in *Failures*, one migration too many as a refusal, mail
 * in Trash and Spam by its absence. *Review and start* and the check step of
 * *Start a migration* now say it in one short list.
 *
 * Pinned: the numbers are the server's, never this bundle's; both languages;
 * a line only for what the migration carries; a read that failed is said, not
 * left out; and nothing on the appliance, which has none of these limits and
 * no route that answers them.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { DiscoveryDomain } from '@openmig/shared';
import { LocaleProvider } from '../../i18n/index.tsx';

const { getMock } = vi.hoisted(() => ({ getMock: vi.fn() }));
vi.mock('../../services/api.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/api.ts')>()),
  default: { get: getMock },
}));
const editionFlag = vi.hoisted(() => ({ selfhost: false }));
vi.mock('../../services/edition.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/edition.ts')>()),
  isSelfHost: () => editionFlag.selfhost,
}));

import { LimitsBeforeStart } from './LimitsBeforeStart.tsx';

const GB = 1024 ** 3;
const show = (carries: ReadonlyArray<DiscoveryDomain> | undefined, locale: 'en' | 'nl' = 'en') => {
  globalThis.localStorage.setItem('ownpace.locale', locale);
  return render(
    <LocaleProvider>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <LimitsBeforeStart carries={carries} />
      </QueryClientProvider>
    </LocaleProvider>,
  );
};
const lines = () => screen.getAllByRole('listitem').map((li) => li.textContent);

beforeEach(() => {
  editionFlag.selfhost = false;
  getMock.mockReset().mockResolvedValue({
    data: { largestFileBytes: 10 * GB, unfinishedMigrations: 12, copiedAtOnce: 2 },
  });
});
afterEach(() => globalThis.localStorage.removeItem('ownpace.locale'));

describe('the limits before Start', () => {
  it('says all four for a migration of mail and files', async () => {
    show(['email', 'file']);
    expect(await screen.findByRole('heading', { name: 'Limits' })).toBeInTheDocument();
    expect(getMock).toHaveBeenCalledWith('/limits');
    expect(lines()).toEqual([
      'A file larger than 10 GB, or one that takes longer than an hour to copy, is not copied. You find it under Failures, and copy it by hand.',
      'Mail in Trash and Spam is not copied. Move a message you want to keep to another folder first.',
      'Your organisation can have 12 migrations at once that are not finished. One migration goes from one old account to one new one, so one person can need more than one.',
      'Migrations take turns: usually at most 2 at a time for your organisation, fewer when it is busy. The others wait.',
    ]);
  });

  it('and in Dutch', async () => {
    show(['email', 'file'], 'nl');
    expect(await screen.findByRole('heading', { name: 'Limieten' })).toBeInTheDocument();
    expect(lines()).toEqual([
      'Een bestand dat groter is dan 10 GB, of waarvan het kopiëren langer dan een uur duurt, wordt niet gekopieerd. U vindt het bij Mislukkingen en kopieert het met de hand.',
      'E-mail in de prullenbak en in spam wordt niet gekopieerd. Verplaats een bericht dat u wilt houden eerst naar een andere map.',
      'Uw organisatie kan 12 migraties tegelijk hebben die nog niet zijn afgerond. Eén migratie gaat van één oud account naar één nieuw account, dus één persoon kan er meer nodig hebben.',
      'Migraties gaan om de beurt: meestal hooguit 2 tegelijk voor uw organisatie, minder als het druk is. De andere wachten.',
    ]);
  });

  // In whole megabytes, as it is set: 500 read *0.488 GB* (2026-12-23).
  it.each([
    ['en', 500, ' 500 MB'],
    ['nl', 500, ' 500 MB'],
    ['en', 1_536, ' 1,536 MB'],
    ['nl', 1_536, ' 1.536 MB'],
    ['en', 2_048, ' 2 GB'],
  ] as const)('says the server’s numbers, whatever they are (%s, %i)', async (locale, mb, said) => {
    getMock.mockResolvedValue({ data: { largestFileBytes: mb * 1024 ** 2, unfinishedMigrations: 30, copiedAtOnce: 4 } });
    show(['file'], locale);
    await screen.findByRole('heading', { name: locale === 'nl' ? 'Limieten' : 'Limits' });
    expect(lines()[0]).toContain(said);
    expect(lines().join(' ')).toMatch(/30 migrati.* 4 /);
  });

  it('leaves out a line about what the migration does not carry', async () => {
    show(['calendar', 'contact']);
    await screen.findByRole('heading', { name: 'Limits' });
    expect(lines()).toHaveLength(2);
    expect(lines().join(' ')).not.toMatch(/larger than|Trash/);
  });

  it('says so when they could not be read, and names no number (hard rule 9)', async () => {
    getMock.mockRejectedValue(new Error('no'));
    show(['email', 'file']);
    expect(await screen.findByText('The limits of this service could not be read just now.')).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('says nothing on the appliance, and does not ask it', async () => {
    editionFlag.selfhost = true;
    const { container } = show(['email', 'file']);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
    expect(getMock).not.toHaveBeenCalled();
  });
});
